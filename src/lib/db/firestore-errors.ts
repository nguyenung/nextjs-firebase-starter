import "server-only";

// gRPC status returned by `DocumentReference.create()` when the document exists
const ALREADY_EXISTS = 6;

export function isAlreadyExistsError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === ALREADY_EXISTS;
}
