import { z } from "zod";

const optionalUrl = (message: string) => z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  z.string().trim().url(message).nullable().optional(),
);

export const updateGeneralSettingsSchema = z.object({
  key: z.string(),
  value: z.string(),
  description: z.string().optional(),
});

export const updateBrandingSettingsSchema = z.object({
  siteName: z.string().optional(),
  siteTitle: z.string().optional(),
  siteTagline: z.string().optional(),
  siteDescription: z.string().optional(),
  logoUrl: z.string().optional(),
  darkLogoUrl: z.string().optional(),
  faviconUrl: z.string().optional(),
  adminPanelName: z.string().optional(),
  adminPanelLogo: z.string().optional(),
  invoiceLogo: z.string().optional(),
  emailHeaderLogo: z.string().optional().nullable(),
  primaryColor: z.string().optional(),
  footerText: z.string().optional(),
  defaultLanguage: z.string().optional(),
  defaultCurrency: z.string().optional(),
  defaultTimezone: z.string().optional(),
});

const optionalEmail = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  z.string().trim().email("Invalid email format").nullable().optional(),
);

export const updateSEOSettingsSchema = z.object({
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  metaKeywords: z.string().optional(),
  canonicalUrl: z.string().optional(),
  ogTitle: z.string().optional(),
  ogDescription: z.string().optional(),
  ogImage: z.string().optional(),
  twitterTitle: z.string().optional(),
  twitterDescription: z.string().optional(),
  twitterImage: z.string().optional(),
  robotsTxt: z.string().optional(),
  customHeadCode: z.string().optional(),
});

export const updateSMTPSettingsSchema = z.object({
  host: z.string().optional(),
  port: z.number().int().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  fromEmail: optionalEmail,
  fromName: z.string().optional(),
  secure: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export const updateAnalyticsSettingsSchema = z.object({
  googleAnalyticsId: z.string().nullable().optional(),
  ga4MeasurementId: z.string().nullable().optional(),
  googleTagManagerId: z.string().nullable().optional(),
  gtmContainerId: z.string().nullable().optional(),
  facebookPixelId: z.string().nullable().optional(),
  metaPixelId: z.string().nullable().optional(),
  tiktokPixelId: z.string().nullable().optional(),
  googleAdsId: z.string().nullable().optional(),
  googleAdsConversionId: z.string().nullable().optional(),
  googleAdsConversionLabel: z.string().nullable().optional(),
  ga4ApiSecret: z.string().nullable().optional(),
  hotjarId: z.string().nullable().optional(),
  enableAnalytics: z.boolean().nullable().optional(),
});

export const updateSecuritySettingsSchema = z.object({
  enable2FA: z.boolean().optional(),
  passwordMinLength: z.number().int().min(1).optional(),
  sessionTimeoutMinutes: z.number().int().min(1).optional(),
  maxLoginAttempts: z.number().int().min(1).optional(),
  enableMaintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().optional(),
});

export const updateShippingSettingsSchema = z.object({
  insideDhakaCharge: z.number().min(0).optional(),
  outsideDhakaCharge: z.number().min(0).optional(),
  defaultShippingCost: z.number().min(0).optional(),
  freeShippingThreshold: z.number().min(0).nullable().optional(),
  freeShippingEnabled: z.boolean().optional(),
  enableFreeShipping: z.boolean().optional(),
});

export const updateTaxSettingsSchema = z.object({
  taxEnabled: z.boolean().optional(),
  enableTax: z.boolean().optional(),
  defaultTaxRate: z.number().min(0).optional(),
  pricesIncludeTax: z.boolean().optional(),
});

export const updateStoreSettingsSchema = z.object({
  whatsappOrderNumber: z.string().optional().nullable(),
  callOrderNumber: z.string().optional().nullable(),
  supportEmail: z.string().email("Invalid email format").optional().nullable().or(z.literal("")),
  supportPhone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  location: optionalUrl("Must be a valid Google Maps URL"),
  facebookUrl: optionalUrl("Invalid Facebook URL"),
  instagramUrl: optionalUrl("Invalid Instagram URL"),
  youtubeUrl: optionalUrl("Invalid YouTube URL"),
  tiktokUrl: optionalUrl("Invalid TikTok URL"),
  linkedinUrl: optionalUrl("Invalid LinkedIn URL"),
});
