import type { ErrorRequestHandler } from "express";

export const apiErrorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) return next(error);

  const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
  switch (status) {
    case 400:
      response.status(400).json({ code: "VALIDATION_ERROR", message: "Invalid request." });
      return;
    case 413:
      response.status(413).json({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
      return;
    case 415:
      response.status(415).json({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Unsupported request encoding." });
      return;
  }
  if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500) {
    response.status(status).json({ code: "REQUEST_ERROR", message: "The request could not be processed." });
    return;
  }
  console.error("API request failed.", error);
  response.status(500).json({ code: "INTERNAL_ERROR", message: "The request could not be completed." });
};
