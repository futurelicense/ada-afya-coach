import { describe, expect, it } from "vitest";
import { displayStatus } from "@/lib/refundStatus";

describe("displayStatus", () => {
  it("returns the record status when no refund is involved", () => {
    expect(displayStatus({ status: "confirmed" })).toBe("confirmed");
    expect(displayStatus({ status: "cancelled", refund_requested_at: null, refunded_at: null })).toBe("cancelled");
  });

  it("shows a pending refund until it is recorded as sent", () => {
    expect(displayStatus({ status: "cancelled", refund_requested_at: "2026-11-11T10:00:00Z" })).toBe("refund pending");
  });

  it("shows refunded once the refund is recorded", () => {
    expect(displayStatus({
      status: "declined",
      refund_requested_at: "2026-11-11T10:00:00Z",
      refunded_at: "2026-11-11T10:01:00Z",
    })).toBe("refunded");
  });
});
