import { axiosInstance } from "../axios";

export const sendFeedback = async (message: string): Promise<void> => {
  await axiosInstance.post("/api/v1/feedback", { message });
};
