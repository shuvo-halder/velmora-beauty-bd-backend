import express from "express";
import {
  initiatePayment,
  getPaymentStatus,
  verifyPayment,
  getMyPayments,
  getOrderPayments,
  getPaymentMethods,
  handleSSLCommerzIPN,
  handleSSLCommerzReturn,
} from "../../controllers/storefront/payment.controller";
import { requireCustomerAuth } from "../../middlewares/customerAuth";
import { validateBody, validateParamsUUID } from "../../middlewares/validation";
import {
  initiatePaymentSchema,
  verifyPaymentSchema,
} from "../../validators/payment.validator";

const router = express.Router();

router.get("/methods", getPaymentMethods);
router.post("/sslcommerz/ipn", handleSSLCommerzIPN);
router.post("/sslcommerz/:outcome(success|fail|cancel)", handleSSLCommerzReturn);

// Protected endpoints
router.use(requireCustomerAuth);

router.get("/", getMyPayments);
router.get("/order/:orderId", validateParamsUUID(["orderId"]), getOrderPayments);
router.post("/initiate", validateBody(initiatePaymentSchema), initiatePayment);
router.post("/verify", validateBody(verifyPaymentSchema), verifyPayment);
router.get("/:id", validateParamsUUID(["id"]), getPaymentStatus);

export default router;
