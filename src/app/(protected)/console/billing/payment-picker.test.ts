import assert from "node:assert/strict";
import { test } from "node:test";
import { planPaymentOptions, type PaymentChannel, type PaymentMethodItem } from "./payment-picker";

const credits: PaymentMethodItem = {
  id: "credits", name: "Credits", category: "credits", description: null,
  isActive: true, visibility: "active",
};
const primary: PaymentMethodItem = { ...credits, id: "primary", name: "Primary processor", category: "idr" };
const usd: PaymentMethodItem = { ...credits, id: "crypto", name: "Crypto processor", category: "usd" };
const qris: PaymentChannel = {
  id: "qris", name: "QRIS", category: "idr", subtitle: "", icon: null, visibility: "active",
  available: true, preferredGatewayId: "backup", gateways: [{ id: "primary" }, { id: "backup" }],
};
const usdChannel: PaymentChannel = {
  ...qris, id: "usd", name: "USD", category: "usd", preferredGatewayId: usd.id, gateways: [{ id: usd.id }],
};
const mixedPlan = { paymentMethods: ["IDR", "CREDITS"], price: 15_000 };

const options = (
  plan = mixedPlan,
  channels: PaymentChannel[] | null = [qris, usdChannel],
  methods = [primary, usd, credits],
  balance = 15_000,
) => planPaymentOptions(plan, methods, channels, 1, balance);

test("QRIS uses its preferred gateway alongside standalone Credits on a 15,000 IDR plan", () => {
  const picker = options();
  assert.deepEqual(picker.channels.map(c => c.id), ["qris"]);
  assert.deepEqual(picker.methods.map(m => m.id), ["credits"]);
  assert.equal(picker.creditsEquivalent, 15_000);
  assert.equal(picker.selectedMethodId, "backup");
});

test("USD uses its channel without exposing the raw processor", () => {
  const picker = options({ ...mixedPlan, paymentMethods: ["USD", "CREDITS"] });
  assert.deepEqual(picker.channels.map(c => c.id), ["usd"]);
  assert.deepEqual(picker.methods.map(m => m.id), ["credits"]);
  assert.equal(picker.selectedMethodId, usd.id);
});

test("a Credits-only plan selects Credits even with no eligible channels", () => {
  const picker = options({ ...mixedPlan, paymentMethods: ["CREDITS"] });
  assert.deepEqual(picker.channels, []);
  assert.deepEqual(picker.methods.map(m => m.id), ["credits"]);
  assert.equal(picker.selectedMethodId, "credits");
});

test("disallowed Credits and external routes without visible channels are not offered", () => {
  const plan = { ...mixedPlan, paymentMethods: ["IDR"] };
  for (const channels of [[], [{ ...qris, visibility: "inactive" }, usdChannel]]) {
    const picker = options(plan, channels);
    assert.deepEqual(picker.channels, []);
    assert.deepEqual(picker.methods, []);
    assert.equal(picker.selectedMethodId, "");
  }
});

test("a zero-price Credits-only plan does not fall back to unrelated rails", () => {
  const picker = options({ price: 0, paymentMethods: ["CREDITS"] });
  assert.deepEqual(picker.channels, []);
  assert.deepEqual(picker.methods, []);
  assert.equal(picker.selectedMethodId, "");
});

test("disabled Credits keeps the existing reason and is not auto-selected", () => {
  const plan = { ...mixedPlan, paymentMethods: ["CREDITS"] };
  for (const [method, balance, reason] of [
    [credits, 14_999, "Insufficient credits"],
    [{ ...credits, isActive: false, visibility: "inactive" }, 15_000, "Unavailable"],
    [{ ...credits, available: false, unavailableReason: " · Credits offline" }, 15_000, "Credits offline"],
  ] as const) {
    const picker = options(plan, [], [method], balance);
    assert.equal(picker.methods[0]?.disabledReason, reason);
    assert.equal(picker.selectedMethodId, "");
  }
});

test("a down channel does not select its raw processor instead of Credits", () => {
  const picker = options(mixedPlan, [{ ...qris, available: false, preferredGatewayId: null }]);
  assert.equal(picker.selectedMethodId, "credits");
});

test("a failed channel lookup still offers Credits without exposing raw external gateways", () => {
  const picker = options(mixedPlan, null);
  assert.deepEqual(picker.methods.map(m => m.id), ["credits"]);
  assert.equal(picker.selectedMethodId, "credits");
});

test("Credits already represented by a channel does not get a second row", () => {
  const picker = options(mixedPlan, [{
    ...qris, id: "credit-channel", category: "credits", preferredGatewayId: credits.id,
    gateways: [{ id: credits.id }],
  }]);
  assert.deepEqual(picker.methods, []);
  assert.equal(picker.selectedMethodId, credits.id);
});
