import "server-only";

// gRPC status returned by `DocumentReference.create()` when the document exists
const ALREADY_EXISTS = 6;
// gRPC status returned by `DocumentReference.update()` when the document does not exist
const NOT_FOUND = 5;

export function isAlreadyExistsError(error: unknown): boolean {
  return hasCode(error, ALREADY_EXISTS);
}

export function isNotFoundError(error: unknown): boolean {
  return hasCode(error, NOT_FOUND);
}

function hasCode(error: unknown, code: number): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
