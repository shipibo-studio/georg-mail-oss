import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import type { z } from "zod";
import { ApiError } from "../errors";

/** What one validation middleware checks: where in the request, and against which schema. */
export interface RouteValidation {
  target: keyof ValidationTargets;
  schema: z.ZodType;
}

// Each middleware remembers its schema, so the OpenAPI document (src/worker/openapi/) reads the
// request bodies, queries and path parameters from the running routes instead of a second copy.
const VALIDATIONS = new WeakMap<object, RouteValidation>();

/** The schema a route's middleware validates against, or undefined for any other handler. */
export function validationOf(handler: unknown): RouteValidation | undefined {
  return typeof handler === "function" ? VALIDATIONS.get(handler) : undefined;
}

/** zod validation that answers with the API's error format instead of Hono's default. */
export function validate<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) {
  const middleware = zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new ApiError("validation_failed", "The request is invalid.", {
        details: result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      });
    }
  });
  VALIDATIONS.set(middleware, { target, schema });
  return middleware;
}
