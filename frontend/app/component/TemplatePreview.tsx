import type { TemplateCreateHeaderType } from "@/app/apiservice/templateservice";

export const renderBody = (body: string, values: string[] = []) =>
    body.replace(/\{\{(\d+)\}\}/g, (_, n) =>
        values[Number(n) - 1] || `{{${n}}}`
    );

interface Props {
    headerType?: TemplateCreateHeaderType | null;
    headerText?: string | null;
    headerMediaUrl?: string | null;
    body: string;
    footerText?: string | null;
    buttonsJson?: string | null;
    values?: string[];
}

export default function TemplatePreview({
    headerType,
    headerText,
    headerMediaUrl,
    body,
    footerText,
    buttonsJson,
    values,
}: Props) {
    let buttons: { type: string; text: string }[] = [];

    try {
        buttons = buttonsJson ? JSON.parse(buttonsJson) : [];
    } catch {
        buttons = [];
    }

    // Plain string, so VIDEO / DOCUMENT compare without type errors
    const type = String(headerType ?? "").toUpperCase();

    return (
        <div className="wa-bubble-wrap">
            <div className="wa-bubble">
                {(type === "TEXT" || !type) && headerText && (
                    <div className="wa-bubble-header">{headerText}</div>
                )}

                {type === "IMAGE" && (
                    <div className="wa-bubble-media">
                        {headerMediaUrl ? (
                            <img
                                src={headerMediaUrl}
                                alt="Template header"
                                className="wa-bubble-image"
                                style={{ width: "100%" }}
                            />
                        ) : (
                            <div className="wa-bubble-media-placeholder">
                                <i className="bi bi-image" />
                                <span>Image header</span>
                            </div>
                        )}
                    </div>
                )}

                {type === "VIDEO" && (
                    <div className="wa-bubble-media">
                        {headerMediaUrl ? (
                            <video
                                key={headerMediaUrl}
                                src={headerMediaUrl}
                                controls
                                preload="metadata"
                                style={{ width: "100%", borderRadius: 6 }}
                            />
                        ) : (
                            <div className="wa-bubble-media-placeholder">
                                <i className="bi bi-camera-video" />
                                <span>Video header</span>
                            </div>
                        )}
                    </div>
                )}

                {type === "DOCUMENT" && (
                    <div className="wa-bubble-media">
                        {headerMediaUrl ? (
                            <a
                                href={headerMediaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="wa-bubble-media-placeholder"
                            >
                                <i className="bi bi-file-earmark-text" />
                                <span>Open document</span>
                            </a>
                        ) : (
                            <div className="wa-bubble-media-placeholder">
                                <i className="bi bi-file-earmark-text" />
                                <span>Document header</span>
                            </div>
                        )}
                    </div>
                )}

                <div style={{ whiteSpace: "pre-wrap" }}>
                    {renderBody(body, values)}
                </div>

                {footerText && (
                    <div className="wa-bubble-footer">{footerText}</div>
                )}
            </div>

            {buttons.map((b, i) => (
                <div key={i} className="wa-bubble-btn">
                    {b.text}
                </div>
            ))}
        </div>
    );
}