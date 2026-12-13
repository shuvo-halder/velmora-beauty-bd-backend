import { prisma } from "../../config/db";
import { AppError } from "../../utils/AppError";
import { Prisma } from "@prisma/client";

const shipmentInclude = Prisma.validator<Prisma.ShipmentInclude>()({
  courier: true,
  order: { select: { id: true, orderNumber: true, customerId: true, shippingAddress: true } },
  items: {
    include: {
      orderItem: {
        include: {
          product: {
            select: {
              name: true,
              images: {
                where: { deletedAt: null },
                orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                take: 1,
                select: { imageUrl: true, url: true, secureUrl: true },
              },
            },
          },
          productVariant: { select: { sku: true } },
        },
      },
    },
  },
  trackingEvents: { orderBy: { timestamp: "desc" } },
});

const mapShipment = (shipment: any) => ({
  id: shipment.id,
  orderId: shipment.orderId,
  orderNumber: shipment.order?.orderNumber || null,
  provider: shipment.provider || shipment.courier?.name || null,
  providerName: shipment.provider || shipment.courier?.name || null,
  carrier: shipment.courier?.name || shipment.provider || null,
  courierName: shipment.courier?.name || shipment.provider || null,
  trackingNumber: shipment.trackingNumber,
  trackingUrl: shipment.trackingUrl || shipment.courier?.trackingUrl || null,
  status: shipment.status,
  shippedAt: shipment.shippedAt,
  deliveredAt: shipment.deliveredAt,
  estimatedDelivery: null,
  estimatedDeliveryDate: null,
  shippingAddress: shipment.order?.shippingAddress || null,
  createdAt: shipment.createdAt,
  updatedAt: shipment.updatedAt,
  items: (shipment.items || []).map((item: any) => {
    const orderItem = item.orderItem;
    const image = orderItem?.product?.images?.[0];
    return {
      id: item.id,
      productId: orderItem?.productId,
      productName: orderItem?.productName || orderItem?.product?.name || "Product",
      name: orderItem?.productName || orderItem?.product?.name || "Product",
      productImage: image?.secureUrl || image?.imageUrl || image?.url || null,
      quantity: item.quantity,
      unitPrice: orderItem?.price == null ? undefined : Number(orderItem.price),
      variantName: orderItem?.productVariant?.sku || null,
      sku: orderItem?.productSku || orderItem?.variantSku || null,
    };
  }),
  itemCount: (shipment.items || []).reduce((total: number, item: any) => total + item.quantity, 0),
  trackingEvents: (shipment.trackingEvents || []).map((event: any) => ({
    id: event.id,
    status: event.status,
    location: event.location,
    description: event.description,
    title: event.status,
    timestamp: event.timestamp,
    createdAt: event.timestamp,
  })),
});

export class StorefrontShipmentService {
  static async getMyShipments(customerId: string, options: { page?: number; limit?: number; status?: string }) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(50, Math.max(1, options.limit || 10));
    const where: any = { deletedAt: null, order: { customerId } };
    if (options.status && options.status !== "ALL") where.status = options.status;

    const [shipments, total] = await Promise.all([
      prisma.shipment.findMany({
        where,
        include: shipmentInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.shipment.count({ where }),
    ]);

    return {
      shipments: shipments.map(mapShipment),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  static async getShipmentById(customerId: string, shipmentId: string) {
    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentId, deletedAt: null, order: { customerId } },
      include: shipmentInclude,
    });
    if (!shipment) throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
    return mapShipment(shipment);
  }

  static async getOrderShipments(customerId: string, orderId: string) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, customerId, deletedAt: null },
      select: { id: true, orderNumber: true },
    });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    const shipments = await prisma.shipment.findMany({
      where: { orderId, deletedAt: null },
      include: shipmentInclude,
      orderBy: { createdAt: "asc" },
    });
    return { orderId: order.id, orderNumber: order.orderNumber, shipments: shipments.map(mapShipment) };
  }

  static async getOrderTracking(customerId: string, orderId: string) {
    const result = await this.getOrderShipments(customerId, orderId);
    return {
      ...result,
      shipments: result.shipments.map((shipment: any) => ({ ...shipment, events: shipment.trackingEvents || [] })),
    };
  }

  static async getGuestOrderTracking(orderNumber: string, phoneOrEmail: string) {
    const identifier = (phoneOrEmail || "").trim();
    if (!orderNumber?.trim() || !identifier) {
      throw new AppError("Order number and phone or email are required", 400, "TRACKING_DETAILS_REQUIRED");
    }
    const order = await prisma.order.findFirst({
      where: {
        orderNumber: orderNumber.trim(),
        deletedAt: null,
        OR: [
          { customerEmail: { equals: identifier, mode: "insensitive" } },
          { shippingAddress: { contains: identifier } },
        ],
      },
      select: { id: true, orderNumber: true },
    });
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    const shipments = await prisma.shipment.findMany({
      where: { orderId: order.id, deletedAt: null },
      include: shipmentInclude,
      orderBy: { createdAt: "asc" },
    });
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      shipments: shipments.map((shipment) => ({ ...mapShipment(shipment), events: mapShipment(shipment).trackingEvents })),
    };
  }
}
