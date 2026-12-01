import { HttpError } from "./HttpError.js";

export function routeParam(
  value: string | string[] | undefined,
  name = "identifier",
): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError(400, `A valid ${name} is required.`, "INVALID_ROUTE_PARAMETER");
  }
  return value;
}
