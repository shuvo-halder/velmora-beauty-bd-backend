import test from "node:test";
import assert from "node:assert/strict";
import { PaymentSecurityService } from "../paymentSecurity.service";
import { StorefrontPaymentService } from "../payment.service";
import { SSLCommerzService, isSSLCommerzAvailable } from "../sslcommerz.service";
import axios from "axios";

test("customer supplied payment references cannot mark a payment paid", async () => {
  await assert.rejects(
    StorefrontPaymentService.verifyPayment("customer", "payment", "made-up-transaction"),
    (error: any) => error.statusCode === 503 && error.code === "PAYMENT_VERIFICATION_UNAVAILABLE"
  );
});

test("public COD webhook cannot mark an order paid", () => {
  assert.throws(
    () => PaymentSecurityService.verifyWebhook("COD", "{}", { paymentId: "payment", amount: 1 }),
    (error: any) => error.statusCode === 400 && error.code === "UNSUPPORTED_PROVIDER"
  );
});

test("missing webhook secret fails closed", () => {
  const previous = process.env.STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_WEBHOOK_SECRET = "";
  try {
    const result = PaymentSecurityService.verifyWebhook("STRIPE", "{}", {}, "t=1,v1=deadbeef");
    assert.equal(result.verified, false);
  } finally {
    if (previous === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previous;
  }
});

test("SSLCommerz remains unavailable without merchant configuration", async () => {
  const id = process.env.SSLCOMMERZ_STORE_ID;
  const password = process.env.SSLCOMMERZ_STORE_PASSWORD;
  delete process.env.SSLCOMMERZ_STORE_ID;
  delete process.env.SSLCOMMERZ_STORE_PASSWORD;
  try {
    assert.equal(isSSLCommerzAvailable(), false);
    await assert.rejects(
      SSLCommerzService.initiate("customer", "order"),
      (error: any) => error.statusCode === 503 && error.code === "PAYMENT_PROVIDER_UNAVAILABLE"
    );
  } finally {
    if (id === undefined) delete process.env.SSLCOMMERZ_STORE_ID;
    else process.env.SSLCOMMERZ_STORE_ID = id;
    if (password === undefined) delete process.env.SSLCOMMERZ_STORE_PASSWORD;
    else process.env.SSLCOMMERZ_STORE_PASSWORD = password;
  }
});

test("SSLCommerz rejects a validation API response that is not valid", async (context) => {
  const names = ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD", "APP_URL", "STOREFRONT_BASE_URL"] as const;
  const previous = names.map(name => process.env[name]);
  process.env.SSLCOMMERZ_STORE_ID = "test-store";
  process.env.SSLCOMMERZ_STORE_PASSWORD = "test-password";
  process.env.APP_URL = "http://localhost:5000";
  process.env.STOREFRONT_BASE_URL = "http://localhost:3000";
  context.mock.method(axios, "get", async () => ({ data: { status: "INVALID_TRANSACTION", risk_level: "0", APIConnect: "DONE" } }) as any);
  try {
    await assert.rejects(
      SSLCommerzService.validateNotification({ val_id: "invalid" }),
      (error: any) => error.statusCode === 400 && error.code === "PAYMENT_NOT_VERIFIED"
    );
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});

test("SSLCommerz rejects an unknown mode or insecure live callback URLs", () => {
  const names = ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD", "APP_URL", "STOREFRONT_BASE_URL", "SSLCOMMERZ_MODE"] as const;
  const previous = names.map(name => process.env[name]);
  process.env.SSLCOMMERZ_STORE_ID = "test-store";
  process.env.SSLCOMMERZ_STORE_PASSWORD = "test-password";
  process.env.APP_URL = "http://localhost:5000";
  process.env.STOREFRONT_BASE_URL = "http://localhost:3000";
  try {
    process.env.SSLCOMMERZ_MODE = "unknown";
    assert.equal(isSSLCommerzAvailable(), false);
    process.env.SSLCOMMERZ_MODE = "live";
    assert.equal(isSSLCommerzAvailable(), false);
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});
