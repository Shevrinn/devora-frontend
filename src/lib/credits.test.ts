import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCreditsPaid } from "./credits";

test("formats Credits paid without a fiat prefix", () => {
  assert.equal(formatCreditsPaid({ currency: "CREDITS", amountCurrency: "150000.0000" }), "150.000");
  assert.equal(formatCreditsPaid({ currency: "CREDITS", amountCurrency: "1234.5678" }), "1.234,5678");
  assert.equal(formatCreditsPaid({ currency: "CREDITS", amountCurrency: "0.0000" }), "0");
});

test("leaves fiat paid formatting to the caller", () => {
  assert.equal(formatCreditsPaid({ currency: "IDR", amountCurrency: "150000.0000" }), null);
  assert.equal(formatCreditsPaid({ currency: "USD", amountCurrency: "2.7600" }), null);
});
