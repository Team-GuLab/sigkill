import { request } from "../http";

export const sendFeedback = (message: string) =>
  request("POST", "/api/v1/feedback", { message });
