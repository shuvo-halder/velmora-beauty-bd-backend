import axios from "axios";
import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/db";
import { AppError } from "../../utils/AppError";
import { PaymentSecurityService } from "./paymentSecurity.service";

const gatewayOrigin = () => process.env.SSLCOMMERZ_MODE === "live"
  ? "https://securepay.sslcommerz.com"
  : "https://sandbox.sslcommerz.com";

const configuredOrigins = () => {
  if (process.env.SSLCOMMERZ_MODE && !["sandbox", "live"].includes(process.env.SSLCOMMERZ_MODE)) return null;
  const apiOrigin = process.env.APP_URL?.replace(/\/$/, "");
  const storefrontOrigin = process.env.STOREFRONT_BASE_URL?.replace(/\/$/, "");
  if (!apiOrigin || !storefrontOrigin) return null;
  try {
    const apiUrl = new URL(apiOrigin);
    const storefrontUrl = new URL(storefrontOrigin);
    if ([apiUrl, storefrontUrl].some(url => !/^https?:$/.test(url.protocol) || url.pathname !== "/" || url.search || url.hash || url.username || url.password)) return null;
    if (process.env.SSLCOMMERZ_MODE === "live" && (apiUrl.protocol !== "https:" || storefrontUrl.protocol !== "https:")) return null;
  } catch { return null; }
  return { apiOrigin, storefrontOrigin };
};

export const isSSLCommerzAvailable = () => Boolean(
  process.env.SSLCOMMERZ_STORE_ID &&
  process.env.SSLCOMMERZ_STORE_PASSWORD &&
  configuredOrigins()
);

const getConfig = () => {
  const origins = configuredOrigins();
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!origins || !storeId || !storePassword) {
    throw new AppError("SSLCommerz is not configured", 503, "PAYMENT_PROVIDER_UNAVAILABLE");
  }
  return { ...origins, storeId, storePassword };
};

export class SSLCommerzService {
  static async initiate(customerId: string, orderId: string) {
    const config = getConfig();
    const order = await prisma.order.findFirst({
      where: { id: orderId, customerId, deletedAt: null },
      include: { customer: true, payments: { where: { provider: "SSLCOMMERZ" }, orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    if (order.paymentMethod !== "SSLCOMMERZ" || order.status === "Cancelled") {
      throw new AppError("Order is not eligible for SSLCommerz payment", 400, "INVALID_PAYMENT_ORDER");
    }
    const payment = order.payments[0];
    if (!payment || payment.status !== "PENDING") {
      throw new AppError("Payment is not pending", 400, "PAYMENT_NOT_PENDING");
    }

    const address = (order.shippingAddress || "").split("\n");
    const phone = order.customer?.phone || address.find(line => line.startsWith("Phone: "))?.slice(7) || "";
    if (!order.customerEmail || !phone || phone === "N/A") {
      throw new AppError("Customer email and phone are required for online payment", 400, "PAYMENT_CONTACT_REQUIRED");
    }
    const reference = `V${payment.id.replace(/-/g, "").slice(0, 23)}${crypto.randomBytes(3).toString("hex")}`;
    const callbackBase = `${config.apiOrigin}/api/storefront/v1/payment/sslcommerz`;
    const payload = new URLSearchParams({
      store_id: config.storeId,
      store_passwd: config.storePassword,
      total_amount: new Prisma.Decimal(payment.amount).toFixed(2),
      currency: payment.currency,
      tran_id: reference,
      success_url: `${callbackBase}/success`,
      fail_url: `${callbackBase}/fail`,
      cancel_url: `${callbackBase}/cancel`,
      ipn_url: `${callbackBase}/ipn`,
      cus_name: address[0] || order.customer?.firstName || "Customer",
      cus_email: order.customerEmail,
      cus_add1: address[1] || "Bangladesh",
      cus_city: address[2]?.split(",")[0] || "Bangladesh",
      cus_state: address[2]?.split(",")[1]?.trim() || "Bangladesh",
      cus_postcode: address[2]?.match(/\b\d{4}\b/)?.[0] || "0000",
      cus_country: "Bangladesh",
      cus_phone: phone,
      shipping_method: "Courier",
      product_name: `Order ${order.orderNumber}`,
      product_category: "Beauty Products",
      product_profile: "general",
      value_a: payment.id,
      value_b: order.id,
    });

    let response: any;
    try {
      response = await axios.post(`${gatewayOrigin()}/gwprocess/v4/api.php`, payload.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000,
      });
    } catch {
      throw new AppError("Could not connect to SSLCommerz", 502, "PAYMENT_PROVIDER_ERROR");
    }
    const gatewayUrl = response.data?.GatewayPageURL;
    let validGatewayUrl = false;
    try { validGatewayUrl = new URL(gatewayUrl).origin === gatewayOrigin(); } catch {}
    if (response.data?.status !== "SUCCESS" || !validGatewayUrl) {
      throw new AppError("SSLCommerz did not create a payment session", 502, "PAYMENT_PROVIDER_ERROR");
    }
    await prisma.paymentTransaction.create({
      data: { paymentId: payment.id, providerReference: reference, status: "PENDING", responsePayload: { sessionKey: response.data?.sessionkey || null, gatewayUrl } },
    });
    return { orderId, paymentId: payment.id, paymentUrl: gatewayUrl };
  }

  static async validateNotification(payload: Record<string, unknown>) {
    const config = getConfig();
    const validationId = typeof payload.val_id === "string" ? payload.val_id : "";
    if (!validationId) throw new AppError("Validation ID is missing", 400, "PAYMENT_VALIDATION_REQUIRED");
    let result: any;
    try {
      const response = await axios.get(`${gatewayOrigin()}/validator/api/validationserverAPI.php`, {
        params: { val_id: validationId, store_id: config.storeId, store_passwd: config.storePassword, format: "json" },
        timeout: 15000,
      });
      result = response.data;
    } catch {
      throw new AppError("SSLCommerz validation is unavailable", 502, "PAYMENT_PROVIDER_ERROR");
    }
    if (!["VALID", "VALIDATED"].includes(result?.status) || String(result?.risk_level) !== "0" || result?.APIConnect !== "DONE") {
      throw new AppError("SSLCommerz did not confirm a safe payment", 400, "PAYMENT_NOT_VERIFIED");
    }
    const paymentId = String(result.value_a || "");
    const orderId = String(result.value_b || "");
    const reference = String(result.tran_id || "");
    const payment = await prisma.payment.findFirst({ where: { id: paymentId, orderId, provider: "SSLCOMMERZ" } });
    const initiation = await prisma.paymentTransaction.findFirst({ where: { paymentId, providerReference: reference, status: "PENDING" } });
    let paidAmount: Prisma.Decimal;
    try { paidAmount = new Prisma.Decimal(result.amount); }
    catch { throw new AppError("SSLCommerz returned an invalid amount", 400, "PAYMENT_MISMATCH"); }
    if (!payment || !initiation || result.currency !== payment.currency || !paidAmount.equals(payment.amount)) {
      throw new AppError("SSLCommerz payment details do not match the order", 400, "PAYMENT_MISMATCH");
    }
    await PaymentSecurityService.processVerifiedPayment("SSLCOMMERZ", {
      verified: true,
      isSuccess: true,
      paymentId,
      orderId,
      providerTransactionId: String(result.bank_tran_id || reference),
      amount: paidAmount,
      currency: result.currency,
      eventId: validationId,
      rawPayload: { validationId, reference, status: result.status },
    });
    return { orderId, paymentId };
  }

  static resultUrl(orderId?: string, paymentId?: string) {
    const { storefrontOrigin } = getConfig();
    const url = new URL("/checkout/payment-result", storefrontOrigin);
    if (orderId) url.searchParams.set("orderId", orderId);
    if (paymentId) url.searchParams.set("paymentId", paymentId);
    return url.toString();
  }
}
