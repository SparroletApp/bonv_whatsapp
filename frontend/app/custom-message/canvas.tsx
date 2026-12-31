"use client";

import { useEffect, useRef, useState } from "react";

import {
    ReactFlow,
    ReactFlowProvider,
    Controls,
    MiniMap,
    Handle,
    Position,
    reconnectEdge,
    addEdge,
    useNodesState,
    useEdgesState,
    useReactFlow,
    type Connection,
    type Edge,
    type Node,
    type NodeProps,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";

import type { TemplateResponse } from "@/app/apiservice/templateservice";

import "../custom-message/custome-message.css";
import botMediaService from "../apiservice/botmediaservice";

type Opt = {
    id: string;
    title: string;
};

interface QuickReplyData {
    text: string;
    buttons: Opt[];
}

interface ListData {
    text: string;
    buttonLabel: string;
    rows: Opt[];
}

interface VideoData {
    url: string;
    caption: string;
}

interface TextData {
    text: string;
}

interface ImageData {
    url: string;
    caption: string;
}

interface InputField {
    id: string;
    question: string;
    variable: string;
    inputType: string;
}

function fieldsOf(data: any): InputField[] {
    if (data?.fields?.length) return data.fields;

    return [{
        id: "f_first",
        question: data?.question ?? "",
        variable: data?.variable ?? "name",
        inputType: data?.inputType ?? "text",
    }];
}

function nextVariable(nodes: Node[]) {
    const used = new Set(
        nodes
            .filter((n) => n.type === "input")
            .flatMap((n) => fieldsOf(n.data).map((f) => f.variable))
    );

    let i = 1;
    while (used.has(`placeholder${i}`)) i++;

    return `placeholder${i}`;
}

interface KeywordData {
    keywords: string;
    matchType: string;
}

interface DelayData {
    duration: number | "";
    unit: string;
}

export interface FlowInitial {
    name: string;
    active: boolean;
    graphJson: string | null;
}

export interface DraftPayload {
    name: string;
    active: boolean;
    graphJson: string;
    templateId: TemplateResponse["id"] | null;
}

interface Props {
    template?: TemplateResponse | null;
    templates?: TemplateResponse[];
    initial?: FlowInitial;
    saving?: boolean;
    error?: string;
    autosave?: boolean;
    onDraft?: (draft: DraftPayload) => void;
    onSave: (
        name: string,
        active: boolean,
        graphJson: string,
        templateId: TemplateResponse["id"] | null
    ) => Promise<void> | void;
    onBack: () => void;
}

const TEMPLATE_NODE_ID = "template-trigger";

const DRAFT_DELAY_MS = 1_000;

const uid = (prefix: string) =>
    `${prefix}_${Math.random().toString(36).slice(2, 8)}`;


function Shell({
    id,
    title,
    color,
    children,
    deletable = true,
    input = true,
    output = true,
}: {
    id: string;
    title: string;
    color: string;
    children: React.ReactNode;
    deletable?: boolean;
    input?: boolean;
    output?: boolean;
}) {
    const { deleteElements } = useReactFlow();

    return (
        <div className="bb-node">
            {input && <Handle type="target" position={Position.Left} />}

            <div className="bb-node-head" style={{ background: color }}>
                <span>{title}</span>

                {deletable && (
                    <button
                        type="button"
                        className="bb-x nodrag"
                        title="Delete block"
                        onClick={() => deleteElements({ nodes: [{ id }] })}
                    >
                        ✕
                    </button>
                )}
            </div>

            <div className="bb-node-body">{children}</div>

            {output && <Handle type="source" position={Position.Right} id="out" />}
        </div>
    );
}

function useSet(id: string) {
    const { updateNodeData } = useReactFlow();

    return (patch: Record<string, unknown>) => {
        updateNodeData(id, patch);
    };
}

function TriggerDelete({ id }: { id: string }) {
    const { deleteElements } = useReactFlow();

    return (
        <button
            type="button"
            className="bb-x nodrag"
            title="Remove trigger"
            onClick={() => deleteElements({ nodes: [{ id }] })}
        >
            ✕
        </button>
    );
}

type HeaderData = {
    headerType?: string;
    headerText?: string | null;
    headerMediaUrl?: string | null;
};

function TemplateHeader({ headerType, headerText, headerMediaUrl }: HeaderData) {
    const [failed, setFailed] = useState(false);
    const type = (headerType ?? "NONE").toUpperCase();

    if (type === "NONE") return null;

    if (type === "TEXT") {
        return headerText ? <div className="bb-tpl-title">{headerText}</div> : null;
    }

    if (!headerMediaUrl || failed) {
        return <div className="bb-tpl-nomedia">{type} header (preview not available)</div>;
    }

    if (type === "IMAGE") {
        return (
            <img
                src={headerMediaUrl}
                alt="Template header"
                className="bb-tpl-media"
                onError={() => setFailed(true)}
            />
        );
    }

    if (type === "VIDEO") {
        return (
            <video
                src={headerMediaUrl}
                controls
                preload="metadata"
                className="bb-tpl-media nodrag"
                onError={() => setFailed(true)}
            />
        );
    }

    return (
        <a href={headerMediaUrl} target="_blank" rel="noreferrer" className="nodrag">
            Open document
        </a>
    );
}

function TemplateNode({ id, data }: NodeProps) {
    const d = data as unknown as HeaderData & {
        templateName?: string;
        body?: string;
        footerText?: string | null;
        buttons?: { id: string; title: string; index: number }[];
    };
    return (
        <div className="bb-node bb-template-node">
            <div className="bb-node-head bb-template-head">
                <span>WhatsApp Template</span>
                <TriggerDelete id={id} />
            </div>

            <div className="bb-node-body">
                <strong>{d.templateName}</strong>

                <TemplateHeader key={d.headerMediaUrl} {...d} />

                <div className="bb-template-body">
                    {d.body || "Template message"}
                </div>

                {d.footerText && <small>{d.footerText}</small>}

                <div className="bb-template-buttons">
                    {(d.buttons ?? []).map((button) => (
                        <div className="bb-template-button" key={button.id}>
                            <span>{button.title}</span>
                            <Handle type="source" position={Position.Right} id={button.id} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function KeywordNode({ id, data }: NodeProps) {
    const d = data as unknown as KeywordData;
    const set = useSet(id);

    return (
        <div className="bb-node bb-template-node">
            <div className="bb-node-head bb-template-head">
                <span>Keyword trigger</span>
                <TriggerDelete id={id} />
            </div>

            <div className="bb-node-body">
                <textarea
                    className="nodrag nowheel"
                    rows={3}
                    maxLength={500}
                    placeholder="Keywords separated by commas, e.g. japan, all packages, price"
                    value={d.keywords ?? ""}
                    onChange={(e) => set({ keywords: e.target.value })}
                />

                <select
                    className="nodrag"
                    value={d.matchType ?? "CONTAINS"}
                    onChange={(e) => set({ matchType: e.target.value })}
                >
                    <option value="CONTAINS">Message contains keyword</option>
                    <option value="EXACT">Message is exactly the keyword</option>
                    <option value="STARTS_WITH">Message starts with keyword</option>
                </select>

                <small>
                    Starts this bot when a customer sends a matching message.
                    No template needed.
                </small>
            </div>

            <Handle type="source" position={Position.Right} id="out" />
        </div>
    );
}


function TextNode({ id, data }: NodeProps) {
    const d = data as unknown as TextData;
    const set = useSet(id);

    return (
        <Shell id={id} title="Text message" color="#2563eb">
            <textarea
                className="nodrag nowheel"
                rows={4}
                maxLength={4096}
                placeholder="Type your custom message"
                value={d.text ?? ""}
                onChange={(e) => set({ text: e.target.value })}
            />
        </Shell>
    );
}

function DelayNode({ id, data }: NodeProps) {
    const d = data as unknown as DelayData;
    const set = useSet(id);

    return (
        <Shell id={id} title="Wait" color="#0f766e">
            <div className="bb-row">
                <input
                    className="nodrag"
                    type="number"
                    min={1}
                    value={d.duration ?? ""}
                    onChange={(e) =>
                        set({
                            duration: e.target.value === "" ? "" : Number(e.target.value),
                        })
                    }
                />

                <select
                    className="nodrag"
                    value={d.unit ?? "seconds"}
                    onChange={(e) => set({ unit: e.target.value })}
                >
                    <option value="seconds">Seconds</option>
                    <option value="minutes">Minutes</option>
                    <option value="hours">Hours</option>
                </select>
            </div>

            <small>The next block runs after this time.</small>
        </Shell>
    );
}

function ImageNode({ id, data }: NodeProps) {
    const d = data as unknown as ImageData;
    const set = useSet(id);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [previewUrl, setPreviewUrl] = useState(d.url ?? "");

    useEffect(() => {
        if (!previewUrl.startsWith("blob:")) {
            return;
        }

        return () => {
            URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const handleImageSelect = async (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setUploadError("");

        const allowedTypes = ["image/jpeg", "image/png"];
        if (!allowedTypes.includes(file.type)) {
            setUploadError("Only JPG and PNG images are allowed.");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setUploadError("Image size must not exceed 5 MB.");
            return;
        }

        const previousUrl = d.url ?? "";
        const temporaryUrl = URL.createObjectURL(file);

        setPreviewUrl(temporaryUrl);
        setUploading(true);

        try {
            const response = await botMediaService.uploadImage(file);

            if (!response.url) {
                throw new Error("Server did not return an image URL.");
            }

            set({ url: response.url });
            setPreviewUrl(response.url);
        } catch (error) {
            console.error("Image upload failed:", error);

            setUploadError(
                error instanceof Error ? error.message : "Unable to upload image."
            );
            setPreviewUrl(previousUrl);
        } finally {
            setUploading(false);
        }
    };

    const removeImage = () => {
        set({ url: "" });
        setPreviewUrl("");
        setUploadError("");
    };

    return (
        <Shell id={id} title="Image" color="#7c3aed">
            <div className="bb-image-upload">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    className="nodrag"
                    style={{ display: "none" }}
                    onChange={handleImageSelect}
                />

                {!previewUrl ? (
                    <div className="bb-image-empty">
                        <div className="bb-image-icon">
                            <i className="bi bi-cloud-arrow-up" />
                        </div>
                        <strong>Select an image</strong>
                        <small>JPG or PNG · Maximum 5 MB</small>
                    </div>
                ) : (
                    <div className="bb-image-preview">
                        <img
                            src={previewUrl}
                            alt="Selected image preview"
                            className="bb-thumb"
                        />
                    </div>
                )}

                <button
                    type="button"
                    className="bb-add nodrag"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                >
                    {uploading
                        ? "Uploading image..."
                        : previewUrl
                            ? "Change image"
                            : "+ Choose image"}
                </button>

                {previewUrl && !uploading && (
                    <button
                        type="button"
                        className="bb-mini nodrag"
                        onClick={removeImage}
                    >
                        Remove image
                    </button>
                )}

                {uploading && (
                    <div className="bb-image-uploading">
                        <span className="bb-image-spinner" />
                        Uploading to Garage...
                    </div>
                )}

                {uploadError && <div className="bb-image-error">{uploadError}</div>}
            </div>

            <input
                className="nodrag"
                placeholder="Caption (optional)"
                maxLength={1024}
                value={d.caption ?? ""}
                onChange={(e) => set({ caption: e.target.value })}
            />
        </Shell>
    );
}

function VideoNode({ id, data }: NodeProps) {
    const d = data as unknown as VideoData;
    const set = useSet(id);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [previewUrl, setPreviewUrl] = useState(d.url ?? "");

    useEffect(() => {
        if (!previewUrl.startsWith("blob:")) {
            return;
        }

        return () => {
            URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const handleVideoSelect = async (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];
        event.target.value = "";

        if (!file) return;

        setUploadError("");

        if (file.type !== "video/mp4") {
            setUploadError("Only MP4 videos are allowed.");
            return;
        }

        if (file.size > 16 * 1024 * 1024) {
            setUploadError("Video size must not exceed 16 MB.");
            return;
        }

        const previousUrl = d.url ?? "";
        const temporaryUrl = URL.createObjectURL(file);

        setPreviewUrl(temporaryUrl);
        setUploading(true);

        try {
            const response = await botMediaService.uploadVideo(file);

            if (!response.url) {
                throw new Error("Server did not return a video URL.");
            }

            set({ url: response.url });
            setPreviewUrl(response.url);
        } catch (error) {
            console.error("Video upload failed:", error);

            setUploadError(
                error instanceof Error ? error.message : "Unable to upload video."
            );
            setPreviewUrl(previousUrl);
        } finally {
            setUploading(false);
        }
    };

    const removeVideo = () => {
        set({ url: "" });
        setPreviewUrl("");
        setUploadError("");
    };

    return (
        <Shell id={id} title="Video" color="#dc2626">
            <div className="bb-image-upload">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,.mp4"
                    className="nodrag"
                    style={{ display: "none" }}
                    onChange={handleVideoSelect}
                />

                {!previewUrl ? (
                    <div className="bb-image-empty">
                        <div className="bb-image-icon">
                            <i className="bi bi-camera-video" />
                        </div>
                        <strong>Select a video</strong>
                        <small>MP4 · Maximum 16 MB</small>
                    </div>
                ) : (
                    <div className="bb-image-preview">
                        <video
                            src={previewUrl}
                            controls
                            className="bb-video-preview"
                        />
                    </div>
                )}

                <button
                    type="button"
                    className="bb-add nodrag"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                >
                    {uploading
                        ? "Uploading video..."
                        : previewUrl
                            ? "Change video"
                            : "+ Choose video"}
                </button>

                {previewUrl && !uploading && (
                    <button
                        type="button"
                        className="bb-mini nodrag"
                        onClick={removeVideo}
                    >
                        Remove video
                    </button>
                )}

                {uploading && (
                    <div className="bb-image-uploading">
                        <span className="bb-image-spinner" />
                        Uploading to Garage...
                    </div>
                )}

                {uploadError && <div className="bb-image-error">{uploadError}</div>}
            </div>

            <input
                className="nodrag"
                placeholder="Video caption (optional)"
                maxLength={1024}
                value={d.caption ?? ""}
                onChange={(e) => set({ caption: e.target.value })}
            />
        </Shell>
    );
}

function QuickReplyNode({ id, data }: NodeProps) {
    const d = data as unknown as QuickReplyData;
    const buttons = d.buttons ?? [];
    const set = useSet(id);

    const { deleteElements, getEdges } = useReactFlow();

    const addButton = () => {
        set({
            buttons: [...buttons, { id: uid("b"), title: "" }],
        });
    };

    const remove = (buttonId: string) => {
        set({
            buttons: buttons.filter((b) => b.id !== buttonId),
        });

        deleteElements({
            edges: getEdges().filter(
                (e) => e.source === id && e.sourceHandle === buttonId
            ),
        });
    };

    return (
        <Shell id={id} title="Interactive buttons" color="#d97706" output={false}>
            <textarea
                className="nodrag nowheel"
                rows={3}
                maxLength={1024}
                placeholder="Enter your message"
                value={d.text ?? ""}
                onChange={(e) => set({ text: e.target.value })}
            />

            <div className="bb-button-heading">
                <strong>Button options</strong>
                <span>{buttons.length} options</span>
            </div>

            {buttons.map((b, index) => (
                <div className="bb-opt" key={b.id}>
                    <input
                        className="nodrag"
                        maxLength={20}
                        placeholder={`Button ${index + 1}`}
                        value={b.title}
                        onChange={(e) =>
                            set({
                                buttons: buttons.map((x) =>
                                    x.id === b.id ? { ...x, title: e.target.value } : x
                                ),
                            })
                        }
                    />

                    <button
                        type="button"
                        className="bb-mini nodrag"
                        onClick={() => remove(b.id)}
                        title="Remove button"
                    >
                        ×
                    </button>

                    <Handle type="source" position={Position.Right} id={b.id} />
                </div>
            ))}

            <button type="button" className="bb-add nodrag" onClick={addButton}>
                + Add another button
            </button>

            <div className="bb-opt bb-default">
                <span>Default (typed / other reply)</span>
                <Handle type="source" position={Position.Right} id="default" />
            </div>
        </Shell>
    );
}

function ListNode({ id, data }: NodeProps) {
    const d = data as unknown as ListData;
    const rows = d.rows ?? [];
    const set = useSet(id);

    const { deleteElements, getEdges } = useReactFlow();

    const remove = (rowId: string) => {
        set({
            rows: rows.filter((r) => r.id !== rowId),
        });

        deleteElements({
            edges: getEdges().filter(
                (e) => e.source === id && e.sourceHandle === rowId
            ),
        });
    };

    return (
        <Shell id={id} title="List menu" color="#0891b2" output={false}>
            <textarea
                className="nodrag nowheel"
                rows={3}
                maxLength={1024}
                placeholder="Message shown above the menu"
                value={d.text ?? ""}
                onChange={(e) => set({ text: e.target.value })}
            />

            <input
                className="nodrag"
                maxLength={20}
                placeholder="Menu button label"
                value={d.buttonLabel ?? ""}
                onChange={(e) => set({ buttonLabel: e.target.value })}
            />

            {rows.map((r) => (
                <div className="bb-opt" key={r.id}>
                    <input
                        className="nodrag"
                        maxLength={24}
                        placeholder="Row title"
                        value={r.title}
                        onChange={(e) =>
                            set({
                                rows: rows.map((x) =>
                                    x.id === r.id ? { ...x, title: e.target.value } : x
                                ),
                            })
                        }
                    />

                    <button
                        type="button"
                        className="bb-mini nodrag"
                        onClick={() => remove(r.id)}
                    >
                        ×
                    </button>

                    <Handle type="source" position={Position.Right} id={r.id} />
                </div>
            ))}

            {rows.length < 10 && (
                <button
                    type="button"
                    className="bb-add nodrag"
                    onClick={() =>
                        set({
                            rows: [...rows, { id: uid("r"), title: "" }],
                        })
                    }
                >
                    + Add row (max 10)
                </button>
            )}

            <div className="bb-opt bb-default">
                <span>Default (typed / other reply)</span>
                <Handle type="source" position={Position.Right} id="default" />
            </div>
        </Shell>
    );
}
function InputNode({ id, data }: NodeProps) {
    const fields = fieldsOf(data);
    const set = useSet(id);
    const { getNodes } = useReactFlow();

    const update = (fieldId: string, patch: Partial<InputField>) =>
        set({ fields: fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)) });

    const addAfter = (index: number) =>
        set({
            fields: [
                ...fields.slice(0, index + 1),
                { id: uid("f"), question: "", variable: nextVariable(getNodes()), inputType: "text" },
                ...fields.slice(index + 1),
            ],
        });

    const removeField = (fieldId: string) =>
        set({ fields: fields.filter((f) => f.id !== fieldId) });

    return (
        <Shell id={id} title="Ask & collect" color="#db2777">
            {fields.map((f, index) => (
                <div key={f.id}>
                    <div className="bb-button-heading">
                        <strong>Question {index + 1}</strong>

                        <div className="bb-icon-group">
                            <button
                                type="button"
                                className="bb-icon bb-icon-add nodrag"
                                title="Add question"
                                onClick={() => addAfter(index)}
                            >
                                +
                            </button>
                            <button
                                type="button"
                                className="bb-icon bb-icon-remove nodrag"
                                title="Remove question"
                                disabled={fields.length === 1}
                                onClick={() => removeField(f.id)}
                            >
                                −
                            </button>
                        </div>
                    </div>

                    <textarea
                        className="nodrag nowheel"
                        rows={2}
                        placeholder="Question, e.g. What is your name?"
                        value={f.question}
                        onChange={(e) => update(f.id, { question: e.target.value })}
                    />

                    <div className="bb-row">
                        {/* <input
                            className="nodrag"
                            placeholder="variable"
                            value={f.variable}
                            onChange={(e) =>
                                update(f.id, {
                                    variable: e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
                                })
                            }
                        /> */}
                        <select
                            className="nodrag"
                            value={f.inputType}
                            onChange={(e) => update(f.id, { inputType: e.target.value })}
                        >
                            <option value="text">Text</option>
                            <option value="number">Number</option>
                            <option value="email">Email</option>
                            <option value="phone">Phone</option>
                        </select>
                    </div>

                    {/* <small>Use it later as {"{{" + (f.variable || "variable") + "}}"}</small> */}
                </div>
            ))}
        </Shell>
    );
}

// function ConditionNode({ id, data }: NodeProps) {
//     const d = data as unknown as ConditionData;
//     const set = useSet(id);
//     return (
//         <Shell id={id} title="Condition" color="#475569" output={false}>
//             <input
//                 className="nodrag"
//                 placeholder="variable"
//                 value={d.variable ?? ""}
//                 onChange={(e) =>
//                     set({
//                         variable: e.target.value.replace(/[^a-zA-Z0-9_]/g, ""),
//                     })
//                 }
//             />
//             <select
//                 className="nodrag"
//                 value={d.operator ?? "equals"}
//                 onChange={(e) => set({ operator: e.target.value })}
//             >
//                 <option value="equals">equals</option>
//                 <option value="not_equals">does not equal</option>
//                 <option value="contains">contains</option>
//                 <option value="gt">greater than</option>
//                 <option value="lt">less than</option>
//             </select>
//             <input
//                 className="nodrag"
//                 placeholder="value"
//                 value={d.value ?? ""}
//                 onChange={(e) => set({ value: e.target.value })}
//             />
//             <div className="bb-opt bb-true">
//                 <span>✓ True</span>
//                 <Handle type="source" position={Position.Right} id="true" />
//             </div>
//             <div className="bb-opt bb-false">
//                 <span>✕ False</span>
//                 <Handle type="source" position={Position.Right} id="false" />
//             </div>
//         </Shell>
//     );
// }


const nodeTypes = {
    template: TemplateNode,
    keyword: KeywordNode,
    text: TextNode,
    image: ImageNode,
    video: VideoNode,
    quickReply: QuickReplyNode,
    list: ListNode,
    input: InputNode,
    delay: DelayNode,
};

const PALETTE: {
    type: keyof typeof nodeTypes;
    label: string;
    hint: string;
    group: string;
}[] = [
        {
            type: "keyword",
            label: "Keyword",
            hint: "Start the bot when a customer sends a word",
            group: "Triggers",
        },
        {
            type: "text",
            label: "Custom Message",
            hint: "Send your own WhatsApp message",
            group: "Messages",
        },
        {
            type: "image",
            label: "Image",
            hint: "Send a picture",
            group: "Messages",
        },
        {
            type: "video",
            label: "Video",
            hint: "Send an MP4 video with caption",
            group: "Messages",
        },
        {
            type: "quickReply",
            label: "Quick Reply",
            hint: "Add interactive buttons",
            group: "Choices",
        },
        {
            type: "list",
            label: "List",
            hint: "Add interactive list options",
            group: "Choices",
        },
        {
            type: "input",
            label: "Ask & Collect",
            hint: "Collect customer information",
            group: "Inputs",
        },
        {
            type: "delay",
            label: "Wait",
            hint: "Pause before the next message",
            group: "Timing",
        },
    ];

function defaultData(type: string): Record<string, unknown> {
    switch (type) {
        case "keyword":
            return { keywords: "", matchType: "CONTAINS" };

        case "text":
            return { text: "" };

        case "image":
            return { url: "", caption: "" };

        case "video":
            return { url: "", caption: "" };

        case "quickReply":
            return {
                text: "",
                buttons: [
                    { id: uid("b"), title: "Yes" },
                    { id: uid("b"), title: "No" },
                ],
            };

        case "list":
            return {
                text: "",
                buttonLabel: "Choose",
                rows: [{ id: uid("r"), title: "Option 1" }],
            };

        case "input":
            return { fields: fieldsOf({}) };

        case "delay":
            return { duration: 10, unit: "seconds" };

        default:
            return {};
    }
}

function quickReplyButtons(
    template: TemplateResponse
): { index: number; text: string }[] {
    try {
        const all: { type: string; text: string }[] = template.buttonsJson
            ? JSON.parse(template.buttonsJson)
            : [];

        return all
            .map((b, index) => ({ ...b, index }))
            .filter((b) => b.type === "QUICK_REPLY")
            .map((b) => ({ index: b.index, text: b.text }));
    } catch {
        return [];
    }
}

function templateNodeFor(
    template: TemplateResponse,
    position: { x: number; y: number }
): Node {
    return {
        id: TEMPLATE_NODE_ID,
        type: "template",
        position,
        data: {
            templateId: template.id,
            headerType: template.headerType,
            headerText: template.headerText,
            headerMediaUrl: template.headerMediaUrl,
            footerText: template.footerText,
            templateName: template.name,
            body: template.body,

            buttons: quickReplyButtons(template).map((b) => ({
                id: `button-${b.index}`,
                title: b.text,
                index: b.index,
            })),
        },
        deletable: true,
    };
}

const hydrate = (node: Node) =>
    node.type === "input"
        ? { fields: fieldsOf(node.data) }
        : { ...defaultData(node.type ?? ""), ...(node.data ?? {}) };

function buildInitial(
    template: TemplateResponse | null | undefined,
    graphJson: string | null
) {
    let saved: { nodes?: Node[]; edges?: Edge[] } = {};

    if (graphJson) {
        try {
            saved = JSON.parse(graphJson);
        } catch (error) {
            console.error("Invalid bot graph JSON:", error);
        }
    }

    const savedNodes: Node[] = Array.isArray(saved.nodes) ? saved.nodes : [];
    const savedEdges: Edge[] = Array.isArray(saved.edges) ? saved.edges : [];

    if (!template) {
        const nodes: Node[] = savedNodes.map((node) => ({
            ...node,
            data: hydrate(node),
            deletable: true,
        }));

        return { nodes, edges: savedEdges };
    }

    const buttons = quickReplyButtons(template).map((button) => ({
        id: `button-${button.index}`,
        title: button.text,
        index: button.index,
    }));

    const oldTriggerIds = new Map<string, number>();

    savedNodes.forEach((node) => {
        if (node.type === "trigger") {
            const data = node.data as Record<string, unknown>;
            const index = Number(data.buttonIndex);

            if (Number.isInteger(index)) {
                oldTriggerIds.set(node.id, index);
            }
        }
    });

    const nodes: Node[] = savedNodes
        .filter((node) => node.type !== "trigger" && node.type !== "template")
        .map((node) => ({
            ...node,
            data: {
                ...defaultData(node.type ?? ""),
                ...(node.data ?? {}),
            },
            deletable: true,
        }));

    const edges: Edge[] = savedEdges.map((edge: Edge) => {
        const oldIndex = oldTriggerIds.get(edge.source);

        if (oldIndex !== undefined) {
            return {
                ...edge,
                source: TEMPLATE_NODE_ID,
                sourceHandle: `button-${oldIndex}`,
                label: buttons.find((b) => b.index === oldIndex)?.title ?? "",
            };
        }

        return edge;
    });

    const savedTemplateNode = savedNodes.find((n) => n.type === "template");

    nodes.push(
        templateNodeFor(
            template,
            savedTemplateNode?.position ?? { x: 80, y: 180 }
        )
    );

    return { nodes, edges };
}

function handlesOf(n: {
    type?: string;
    data: Record<string, unknown>;
}): string[] {
    const d = n.data as any;

    switch (n.type) {
        case "template":
            return (d.buttons ?? []).map((b: Opt) => b.id);

        case "quickReply":
            return [...(d.buttons ?? []).map((b: Opt) => b.id), "default"];

        case "list":
            return [...(d.rows ?? []).map((r: Opt) => r.id), "default"];

        case "condition":
            return ["true", "false"];

        default:
            return ["out"];
    }
}

function serialise(nodes: Node[], edges: Edge[]) {
    const byId = new Map(nodes.map((n) => [n.id, n]));

    return {
        nodes: nodes.map((n) => ({
            id: n.id,
            type: n.type,
            position: n.position,
            data:
                n.type === "input"
                    ? {
                        ...n.data,
                        // the save check still expects these, so copy Question 1
                        question: fieldsOf(n.data)[0].question,
                        variable: fieldsOf(n.data)[0].variable,
                        inputType: fieldsOf(n.data)[0].inputType,
                    }
                    : n.data,
        })),

        edges: edges
            .filter((e) => {
                const source = byId.get(e.source);

                return (
                    source &&
                    byId.has(e.target) &&
                    handlesOf(source as any).includes(e.sourceHandle ?? "out")
                );
            })
            .map((e) => ({
                id: e.id,
                source: e.source,
                target: e.target,
                sourceHandle: e.sourceHandle ?? "out",
                label: e.label,
            })),
    };
}

function Editor({
    template,
    templates = [],
    initial,
    saving = false,
    error = "",
    autosave = false,
    onDraft,
    onSave,
    onBack,
}: Props) {
    const wrap = useRef<HTMLDivElement>(null);

    const { screenToFlowPosition } = useReactFlow();

    const defaultName = template ? `${template.name} bot` : "New bot";

    const initialData: FlowInitial = initial ?? {
        name: defaultName,
        active: true,
        graphJson: null,
    };

    const [start] = useState(() =>
        buildInitial(template, initialData.graphJson ?? null)
    );

    const [nodes, setNodes, onNodesChange] = useNodesState<Node>(start.nodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(start.edges);

    const [name, setName] = useState(initialData.name || defaultName);
    const [active, setActive] = useState(initialData.active ?? true);
    const [localError, setLocalError] = useState("");
    const [showTemplates, setShowTemplates] = useState(false);

    const templateNode = nodes.find((n) => n.type === "template");
    const keywordNode = nodes.find((n) => n.type === "keyword");
    const selectedTemplateId = templateNode
        ? ((templateNode.data as any).templateId ?? null)
        : null;


    const onDraftRef = useRef(onDraft);
    onDraftRef.current = onDraft;

    const baselineRef = useRef<string | null>(null);
    const lastDraftRef = useRef<string>("");
    const pendingRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (!autosave) {
            pendingRef.current = null;
            return;
        }

        const tpl = nodes.find((n) => n.type === "template");

        const payload: DraftPayload = {
            name: name.trim(),
            active,
            graphJson: JSON.stringify(serialise(nodes, edges)),
            templateId: tpl ? ((tpl.data as any).templateId ?? null) : null,
        };

        const snapshot = JSON.stringify(payload);

        if (baselineRef.current === null) {
            baselineRef.current = snapshot;
            lastDraftRef.current = snapshot;
            return;
        }

        if (snapshot === lastDraftRef.current || nodes.length === 0) return;

        const run = () => {
            lastDraftRef.current = snapshot;
            pendingRef.current = null;
            onDraftRef.current?.(payload);
        };

        pendingRef.current = run;

        const timer = setTimeout(run, DRAFT_DELAY_MS);

        return () => {
            clearTimeout(timer);
            pendingRef.current = null;
        };
    }, [nodes, edges, name, active, autosave]);

    const handleBack = () => {
        pendingRef.current?.();
        onBack();
    };


    const centre = () => {
        const rect = wrap.current?.getBoundingClientRect();

        const point = screenToFlowPosition({
            x: rect ? rect.left + rect.width / 2 : 400,
            y: rect ? rect.top + rect.height / 2 : 300,
        });

        return {
            x: point.x + Math.random() * 60 - 30,
            y: point.y + Math.random() * 60 - 30,
        };
    };

    const hasTrigger = () =>
        nodes.some((n) => n.type === "template" || n.type === "keyword");

    const TRIGGER_LIMIT_MESSAGE =
        "If a customer types a message instead of tapping a template button, this flow won't continue. A matching keyword bot will start; otherwise no reply is sent.";

    const addNode = (type: string, position: { x: number; y: number }) => {
        if (type === "keyword" && hasTrigger()) {
            setLocalError(TRIGGER_LIMIT_MESSAGE);
            return;
        }

        setLocalError("");

        setNodes((current) => [
            ...current,
            {
                id: uid(type),
                type,
                position,
                data:
                    type === "input"
                        ? { fields: [{ ...fieldsOf({})[0], variable: nextVariable(current) }] }
                        : defaultData(type),
            },
        ]);
    };
    const addTemplate = (t: TemplateResponse) => {
        if (hasTrigger()) {
            setLocalError(TRIGGER_LIMIT_MESSAGE);
            return;
        }

        setLocalError("");
        setNodes((current) => [...current, templateNodeFor(t, centre())]);
    };

    const onConnect = (connection: Connection) => {
        if (!connection.source || !connection.target) return;

        const sourceNode = nodes.find((n) => n.id === connection.source);

        const handleId = connection.sourceHandle ?? "out";
        const existing = edges.find(
            (e) =>
                e.source === connection.source &&
                e.target === connection.target &&
                (e.sourceHandle ?? "out") === handleId
        );

        if (existing) {
            setEdges((current) => current.filter((e) => e.id !== existing.id));
            return;
        }
        if (
            sourceNode?.type === "template" &&
            !handlesOf(sourceNode as any).includes(handleId)
        ) {
            return;
        }

        setEdges((current) =>
            addEdge(
                {
                    ...connection,
                    id: uid("edge"),
                    sourceHandle: handleId,
                    label:
                        sourceNode?.type === "template"
                            ? ((sourceNode.data as any).buttons ?? []).find(
                                (b: Opt) => b.id === handleId
                            )?.title
                            : undefined,
                    animated: true,
                    style: {
                        stroke: "#64748b",
                        strokeWidth: 2,
                    },
                },
                current.filter(
                    (edge) =>
                        !(
                            edge.source === connection.source &&
                            (edge.sourceHandle ?? "out") === handleId
                        )
                )
            )
        );
    };

    const reconnected = useRef(false);

    const onReconnectStart = () => {
        reconnected.current = false;
    };

    const onReconnect = (oldEdge: Edge, connection: Connection) => {
        reconnected.current = true;
        setEdges((current) => reconnectEdge(oldEdge, connection, current));
    };

    const onReconnectEnd = (_: unknown, edge: Edge) => {
        if (!reconnected.current) {
            setEdges((current) => current.filter((e) => e.id !== edge.id));
        }
    };

    const onDotClick = (event: React.MouseEvent) => {
        const dot = (event.target as HTMLElement).closest<HTMLElement>(
            ".react-flow__handle"
        );
        if (!dot) return;

        const nodeId = dot.dataset.nodeid;
        const handleId = dot.dataset.handleid ?? "out";
        const isSource = dot.classList.contains("source");

        setEdges((current) =>
            current.filter((e) =>
                isSource
                    ? !(e.source === nodeId && (e.sourceHandle ?? "out") === handleId)
                    : e.target !== nodeId
            )
        );
    };

    const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();

        const type = event.dataTransfer.getData("application/bb-node");

        if (!type || !(type in nodeTypes) || type === "template") {
            return;
        }

        addNode(
            type,
            screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
            })
        );
    };

    const onDragOver = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    };

    const handleSave = async () => {
        setLocalError("");

        if (!name.trim()) {
            setLocalError("Give the bot a name.");
            return;
        }

        const graph = serialise(nodes, edges);
        const badWait = graph.nodes.some((n) => {
            if (n.type !== "delay") return false;

            const { duration, unit } = n.data as unknown as DelayData;
            const multiplier = unit === "hours" ? 3600 : unit === "minutes" ? 60 : 1;

            return (
                !Number.isInteger(duration) ||
                Number(duration) < 1 ||
                Number(duration) * multiplier > 23 * 3600
            );
        });

        if (badWait) {
            setLocalError("Each Wait block needs a whole number, up to 23 hours.");
            return;
        }
        const badInput = graph.nodes.some((n) => {
            if (n.type !== "input") return false;
            const fields = fieldsOf(n.data);
            return (
                fields.some((f) => !f.question.trim() || !f.variable) ||
                new Set(fields.map((f) => f.variable)).size !== fields.length
            );
        });

        if (badInput) {
            setLocalError("Each question needs text and a unique variable name.");
            return;
        }
        const tplNode = graph.nodes.find((n) => n.type === "template");
        const kwNode = graph.nodes.find((n) => n.type === "keyword");

        let templateId: TemplateResponse["id"] | null = null;

        if (tplNode) {
            if (!graph.edges.some((e) => e.source === tplNode.id)) {
                setLocalError("Connect at least one template button to a message.");
                return;
            }

            templateId = (tplNode.data as any).templateId ?? null;
        } else if (kwNode) {
            const keywords = String((kwNode.data as any)?.keywords ?? "").trim();

            if (!keywords) {
                setLocalError(
                    "Enter at least one keyword in the Keyword trigger block."
                );
                return;
            }

            if (!graph.edges.some((e) => e.source === kwNode.id)) {
                setLocalError("Connect the Keyword trigger block to a message.");
                return;
            }
        } else {
            setLocalError(
                "Add a trigger first: pick a template or the Keyword block from the sidebar."
            );
            return;
        }

        try {
            await onSave(name.trim(), active, JSON.stringify(graph), templateId);
        } catch (err) {
            console.error("Bot save failed:", err);

            setLocalError(
                err instanceof Error ? err.message : "Unable to save bot."
            );
        }
    };

    const groups = Array.from(new Set(PALETTE.map((p) => p.group)));

    return (
        <div className="bb-editor">
            <div className="bb-toolbar">
                <button
                    type="button"
                    className="bb-btn bb-btn-ghost"
                    onClick={handleBack}
                >
                    ← Back
                </button>

                <input
                    className="bb-name"
                    placeholder="Bot name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />

                <span className="bb-tpl">
                    Starts from:
                    <strong>
                        {templateNode
                            ? String((templateNode.data as any).templateName ?? "Template")
                            : keywordNode
                                ? "Keyword"
                                : "Not selected"}
                    </strong>
                </span>

                <label className="bb-switch">
                    <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => setActive(e.target.checked)}
                    />

                    <span>{active ? "Active" : "Paused"}</span>
                </label>

                <button
                    type="button"
                    className="bb-btn bb-btn-primary"
                    disabled={saving}
                    onClick={handleSave}
                >
                    {saving ? "Saving…" : "Save bot"}
                </button>
            </div>

            {(localError || error) && (
                <div className="bb-alert">{localError || error}</div>
            )}

            <div className="bb-body">
                <div
                    className="bb-canvas"
                    ref={wrap}
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                >

                    {/* <details className="bb-info-card" open>
                        <div className="summary-did">
                            <summary>ⓘ If a customer types instead of tapping</summary>
                        </div>
                        <div className="temp-did">
                            <p>
                                <strong>After a template:</strong> only a button tap continues
                                this flow.
                            </p>
                            <p>
                                <strong>Keyword match:</strong> if the typed message matches an
                                active keyword bot, that bot starts.
                            </p>
                        </div>
                    </details> */}
                    <ReactFlow
                        nodes={nodes}
                        edges={edges}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onConnect={onConnect}
                        onReconnectStart={onReconnectStart}
                        onReconnect={onReconnect}
                        onReconnectEnd={onReconnectEnd}
                        reconnectRadius={20}
                        nodeTypes={nodeTypes}
                        deleteKeyCode={["Backspace", "Delete"]}
                        fitView
                        fitViewOptions={{
                            maxZoom: 1,
                            padding: 0.3,
                        }}
                        minZoom={0.3}
                    >
                        <Controls />
                        <MiniMap pannable zoomable />
                    </ReactFlow>
                </div>

                <aside className="bb-palette">
                    {groups.map((group) => (
                        <div key={group}>
                            <h4>{group}</h4>

                            {PALETTE.filter((p) => p.group === group).map((p) => (
                                <div
                                    key={p.type}
                                    className="bb-pal-item"
                                    draggable
                                    onDragStart={(event) => {
                                        event.dataTransfer.setData(
                                            "application/bb-node",
                                            p.type
                                        );

                                        event.dataTransfer.effectAllowed = "move";
                                    }}
                                    onClick={() => addNode(p.type, centre())}
                                >
                                    <strong>{p.label}</strong>
                                    <small>{p.hint}</small>
                                </div>
                            ))}

                            {group === "Triggers" && (
                                <>
                                    <div
                                        className={`bb-pal-item bb-pal-template${showTemplates ? " bb-pal-selected" : ""}`}
                                        onClick={() => setShowTemplates((v) => !v)}
                                    >
                                        <strong className="bb-pal-row">
                                            <span>Template</span>
                                            <span className="bb-pal-chevron">
                                                {showTemplates ? "▲" : "▼"}
                                            </span>
                                        </strong>
                                        <small>Start the bot when a customer taps a template button</small>
                                    </div>

                                    {showTemplates && (
                                        <div className="bb-pal-sublist">
                                            {templates.length === 0 ? (
                                                <small className="bb-pal-empty">
                                                    No templates with Quick Reply buttons yet.
                                                </small>
                                            ) : (
                                                templates.map((t) => {
                                                    const selected = selectedTemplateId === t.id;

                                                    return (
                                                        <div
                                                            key={t.id}
                                                            className={`bb-pal-subitem${selected ? " bb-pal-selected" : ""}`}
                                                            onClick={() => {
                                                                addTemplate(t);
                                                                setShowTemplates(false);
                                                            }}
                                                        >
                                                            <strong>
                                                                {t.name}
                                                                {selected && (
                                                                    <span className="bb-pal-check"> ✓</span>
                                                                )}
                                                            </strong>
                                                            <small>
                                                                {quickReplyButtons(t).length} quick reply
                                                                button(s)
                                                            </small>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    ))}

                    <p className="bb-help">
                        Pick one trigger first: a template or the Keyword block. Then
                        drag message blocks onto the canvas (or click them) and connect
                        them with the ● handles.
                    </p>
                </aside>
            </div>
        </div>
    );
}

export default function FlowCanvas(props: Props) {
    return (
        <ReactFlowProvider>
            <Editor {...props} />
        </ReactFlowProvider>
    );
}