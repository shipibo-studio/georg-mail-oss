// The open-source mail client has no workspace API: the mock answers it with a not found, like the
// mail client's Worker does.
import type { IncomingMessage, ServerResponse } from "node:http";

export const mockV1 = {
  reset() {},
  arrive() {},
  // The hosted product's welcome: no workspace here, so nothing to set up.
  welcome(_stage: string) {},
  // The hosted product's plans and billing: none here, so no scenario to switch to.
  billingScenarios: [] as string[],
  billing(_scenario: string) {},
  // The hosted product's audit trail: none here, so nothing to record.
  audit(_action: string, _targetId?: string | null) {},
  async handle(_request: IncomingMessage, response: ServerResponse) {
    response.statusCode = 404;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ error: { code: "not_found", message: "Not found" } }));
  },
};
