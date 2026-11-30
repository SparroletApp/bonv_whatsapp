import api from "./apiservice";

export interface BotMediaUploadResponse {
    status: number;
    message: string;
    url: string;
    filename: string;
}

const botMediaService = {
    async uploadImage(file: File): Promise<BotMediaUploadResponse> {
        const formData = new FormData();
        formData.append("file", file);

        const response = await api.post<BotMediaUploadResponse>(
            "/api/bot-media/upload",
            formData
        );

        return response;
    },
};

export default botMediaService;