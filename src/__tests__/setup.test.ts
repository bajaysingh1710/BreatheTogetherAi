import {
  AppError,
  GenerationError,
  NotFoundError,
  RateLimitError,
  ValidationError,
  isAppError,
} from "@/lib/errors";
import { sanitizeForPrompt } from "@/lib/sanitize";

describe("Error hierarchy", () => {
  it("assigns expected HTTP status codes", () => {
    expect(new AppError("fail").statusCode).toBe(500);
    expect(new ValidationError("bad input", "field required").statusCode).toBe(400);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new RateLimitError(30).statusCode).toBe(429);
    expect(new GenerationError("ai failed").statusCode).toBe(502);
  });

  it("identifies AppError subclasses via isAppError", () => {
    expect(isAppError(new ValidationError("x", "y"))).toBe(true);
    expect(isAppError(new Error("generic"))).toBe(false);
  });
});

describe("sanitizeForPrompt", () => {
  it("strips control characters, triple backticks, and script tags", () => {
    const dirty = "  hello\x00 ```json <script>alert(1)</script>world  ";
    const clean = sanitizeForPrompt(dirty);
    expect(clean).toBe("hello json world");
  });

  it("truncates to maxLength", () => {
    const longText = "a".repeat(500);
    expect(sanitizeForPrompt(longText, 100)).toHaveLength(100);
  });
});
