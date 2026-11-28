export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ValidationError extends AppError {
  constructor(
    message: string,
    public readonly details: string
  ) {
    super(message, 400);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = "Resource not found") {
    super(message, 404);
  }
}

export class RateLimitError extends AppError {
  constructor(public readonly retryAfterSeconds: number) {
    super("Too many requests", 429);
  }
}

export class GenerationError extends AppError {
  constructor(
    message: string,
    public readonly cause?: Error
  ) {
    super(message, 502);
  }
}

export const isAppError = (err: unknown): err is AppError =>
  err instanceof AppError;
