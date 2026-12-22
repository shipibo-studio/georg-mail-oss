import { describe, expect, test } from "vitest";
import { ApiError } from "../src/api/client";
import { apiErrorMessage, isPlanLimited, splitAtPlanName } from "../src/components/PlanLink";

describe("the plan's name in the API's messages", () => {
  test("is cut out of a message that names it, and nothing else is touched", () => {
    expect(splitAtPlanName("Webhooks are part of the Pro Max plan.")).toEqual(["Webhooks are part of the ", "."]);
    expect(splitAtPlanName("An account can have up to 20 webhooks.")).toBeNull();
  });

  test("a plan limit is told apart from other refusals", () => {
    expect(isPlanLimited(new ApiError("Webhooks are part of the Pro Max plan.", 403, "plan_limit"))).toBe(true);
    expect(isPlanLimited(new ApiError("Not allowed.", 403, "forbidden"))).toBe(false);
    expect(isPlanLimited(new Error("plan_limit"))).toBe(false);
    expect(isPlanLimited(null)).toBe(false);
  });

  test("only a plan limit that names the plan becomes a link; the rest is shown as it is", () => {
    const limit = apiErrorMessage(new ApiError("Notify hooks are part of the Pro Max plan.", 403, "plan_limit"), "x");
    expect(typeof limit).toBe("object");
    expect(apiErrorMessage(new ApiError("The name is taken.", 409, "conflict"), "x")).toBe("The name is taken.");
    expect(apiErrorMessage(new ApiError("An account can have up to 20 webhooks.", 403, "plan_limit"), "x")).toBe(
      "An account can have up to 20 webhooks.",
    );
    expect(apiErrorMessage(new Error("boom"), "Something went wrong.")).toBe("Something went wrong.");
  });
});
