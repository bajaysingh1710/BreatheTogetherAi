type LogLevel = "INFO" | "WARN" | "ERROR";

export function log(
  level: LogLevel,
  message: string,
  data?: Record<string, unknown>
): void {
  const entry = {
    severity: level,
    message,
    timestamp: new Date().toISOString(),
    ...data,
  };
  if (level === "ERROR") {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

export const logInfo = (msg: string, data?: Record<string, unknown>) =>
  log("INFO", msg, data);

export const logWarn = (msg: string, data?: Record<string, unknown>) =>
  log("WARN", msg, data);

export const logError = (msg: string, data?: Record<string, unknown>) =>
  log("ERROR", msg, data);
