
import api, { apiService } from "./apiservice";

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

        const response = await apiService.post<BotMediaUploadResponse>(
            "/bot-media/upload",
            formData,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }
        );

        return response.data;
    },

    async uploadVideo(file: File): Promise<BotMediaUploadResponse> {
        const formData = new FormData();
        formData.append("file", file);

        const response = await apiService.post<BotMediaUploadResponse>(
            "/bot-media/upload-video",
            formData,
            {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }
        );

        return response.data;
    },
};

export default botMediaService;
