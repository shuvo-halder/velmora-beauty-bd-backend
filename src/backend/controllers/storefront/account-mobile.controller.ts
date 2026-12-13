import { NextFunction, Response } from "express";
import crypto from "crypto";
import { prisma } from "../../config/db";
import { CustomerAuthRequest } from "../../middlewares/customerAuth";
import { AppError } from "../../utils/AppError";
import { normalizePhone } from "../../utils/phone";
import { emailService } from "../../services/email.service";
import { StorefrontAccountService } from "../../services/storefront/account.service";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

const hashOtp = (otp: string) => crypto.createHash("sha256").update(otp).digest("hex");

export const requestMobileChange = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.customer!.id;
    const phone = normalizePhone(req.body.newPhone);
    if (!phone) return next(new AppError("Invalid Bangladesh mobile number", 400, "INVALID_PHONE"));

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.email) return next(new AppError("Customer email is required for phone verification", 400, "EMAIL_REQUIRED"));
    if (customer.phone === phone) return next(new AppError("New phone must be different", 400, "PHONE_UNCHANGED"));

    const existing = await prisma.customer.findUnique({ where: { phone } });
    if (existing && existing.id !== customerId) return next(new AppError("This phone number is already in use", 409, "PHONE_IN_USE"));

    const latest = await prisma.customerOtp.findFirst({
      where: { identifier: customerId, purpose: "CHANGE_MOBILE", isUsed: false, resendAvailableAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (latest) return next(new AppError("Please wait before requesting another verification code", 429, "OTP_COOLDOWN"));

    const otp = crypto.randomInt(100000, 1000000).toString();
    await prisma.customerOtp.updateMany({
      where: { identifier: customerId, purpose: "CHANGE_MOBILE", isUsed: false },
      data: { isUsed: true },
    });
    await prisma.customerOtp.create({
      data: {
        identifier: customerId,
        otpHash: hashOtp(otp),
        purpose: "CHANGE_MOBILE",
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
        resendAvailableAt: new Date(Date.now() + RESEND_COOLDOWN_MS),
        ipAddress: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip,
      },
    });

    try {
      await emailService.sendPhoneChangeVerificationEmail(customer.email, customer.firstName, otp);
    } catch (error) {
      await prisma.customerOtp.updateMany({ where: { identifier: customerId, purpose: "CHANGE_MOBILE", isUsed: false }, data: { isUsed: true } });
      throw error;
    }

    res.status(200).json({ status: "success", message: "A verification code has been sent to your account email." });
  } catch (error) {
    next(error);
  }
};

export const verifyMobileChange = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.customer!.id;
    const phone = normalizePhone(req.body.newPhone);
    if (!phone) return next(new AppError("Invalid Bangladesh mobile number", 400, "INVALID_PHONE"));

    const existing = await prisma.customer.findUnique({ where: { phone } });
    if (existing && existing.id !== customerId) return next(new AppError("This phone number is already in use", 409, "PHONE_IN_USE"));

    const otpRecord = await prisma.customerOtp.findFirst({
      where: { identifier: customerId, purpose: "CHANGE_MOBILE", isUsed: false },
      orderBy: { createdAt: "desc" },
    });
    if (!otpRecord || otpRecord.expiresAt <= new Date()) return next(new AppError("Verification code is invalid or expired", 400, "OTP_INVALID"));
    if (otpRecord.attempts >= otpRecord.maxAttempts) return next(new AppError("Too many verification attempts", 429, "OTP_ATTEMPTS_EXCEEDED"));

    if (hashOtp(req.body.otp) !== otpRecord.otpHash) {
      await prisma.customerOtp.update({ where: { id: otpRecord.id }, data: { attempts: { increment: 1 } } });
      return next(new AppError("Verification code is invalid", 400, "OTP_INVALID"));
    }

    await prisma.$transaction(async (tx) => {
      const conflict = await tx.customer.findUnique({ where: { phone } });
      if (conflict && conflict.id !== customerId) throw new AppError("This phone number is already in use", 409, "PHONE_IN_USE");
      await tx.customerOtp.update({ where: { id: otpRecord.id }, data: { isUsed: true } });
      await tx.customer.update({ where: { id: customerId }, data: { phone, phoneVerified: true, phoneVerifiedAt: new Date() } });
    });

    const profile = await StorefrontAccountService.getProfile(customerId);
    res.status(200).json({ status: "success", message: "Phone number changed and verified successfully.", data: { profile, customer: profile } });
  } catch (error) {
    next(error);
  }
};

export class AccountMobileController {
  public static requestMobileChange = requestMobileChange;
  public static verifyMobileChange = verifyMobileChange;
}
