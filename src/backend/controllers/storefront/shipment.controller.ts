import { Response, NextFunction } from "express";
import { CustomerAuthRequest } from "../../middlewares/customerAuth";
import { StorefrontShipmentService } from "../../services/storefront/shipment.service";

export const getMyShipments = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 10;
    const status = req.query.status as string | undefined;
    const data = await StorefrontShipmentService.getMyShipments(req.customer!.id, { page, limit, status });
    res.status(200).json({ status: "success", data });
  } catch (error) { next(error); }
};

export const getShipmentById = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const shipment = await StorefrontShipmentService.getShipmentById(req.customer!.id, req.params.shipmentId);
    res.status(200).json({ status: "success", data: { shipment } });
  } catch (error) { next(error); }
};

export const getOrderShipments = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await StorefrontShipmentService.getOrderShipments(req.customer!.id, req.params.orderId);
    res.status(200).json({ status: "success", data });
  } catch (error) { next(error); }
};

export const getOrderTracking = async (req: CustomerAuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await StorefrontShipmentService.getOrderTracking(req.customer!.id, req.params.orderId);
    res.status(200).json({ status: "success", data });
  } catch (error) { next(error); }
};

export class ShipmentController {
  public static getMyShipments = getMyShipments;
  public static getShipmentById = getShipmentById;
  public static getOrderShipments = getOrderShipments;
  public static getOrderTracking = getOrderTracking;
}
