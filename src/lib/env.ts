import { logWarn } from "./logger";

export interface ServerEnv {
  geminiApiKey: string | undefined;
  googleCloudProject: string | undefined;
  googleCloudRegion: string;
  appUrl: string;
}

let warnedMissingGemini = false;

export function getServerEnv(): ServerEnv {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || undefined;
  const googleCloudProject =
    process.env.GOOGLE_CLOUD_PROJECT?.trim() || undefined;
  const googleCloudRegion =
    process.env.GOOGLE_CLOUD_REGION?.trim() || "asia-south1";
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

  if (!geminiApiKey && !googleCloudProject && !warnedMissingGemini) {
    warnedMissingGemini = true;
    logWarn("Neither GEMINI_API_KEY nor GOOGLE_CLOUD_PROJECT is configured", {
      feature: "breathe-ai",
    });
  }

  return {
    geminiApiKey,
    googleCloudProject,
    googleCloudRegion,
    appUrl,
  };
}
