const crypto = require('crypto');
const { z } = require('zod');
const prisma = require('../../config/prisma');
const { createError } = require('../../middleware/errorMiddleware');
const { generateOrderRef, parsePositiveInt } = require('../orders/orders.controller');
const {
  createNotification,
  createNotificationsBulk,
  notifyApprovedFarmers,
} = require('../notifications/notifications.service');
const { validateAttachments } = require('./attachments.validator');

const REF_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const VALID_REQUEST_STATUSES = [
  'DRAFT',
  'OPEN',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'EXPIRED',
  'CANCELLED',
];
const VALID_OFFER_STATUSES = [
  'PENDING',
  'UNDER_NEGOTIATION',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'EXPIRED',
];

function generateRequestRef() {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  let rand = '';
  for (let i = 0; i < 5; i += 1) {
    rand += REF_ALPHABET[crypto.randomInt(0, REF_ALPHABET.length)];
  }
  return `REQ-${ym}-${rand}`;
}

const attachmentInputSchema = z.object({
  fileName: z.string().min(1).max(150),
  dataUrl: z.string().min(20),
});

const createRequestSchema = z.object({
  catalogProductId: z.string().trim().min(1).optional().nullable(),
  produceName: z.string().trim().min(2, 'Produce name is required').max(150),
  category: z.string().trim().min(2, 'Category is required').max(120),
  requestedQuantity: z.coerce.number().int().positive('Requested quantity must be greater than 0').max(1000000),
  unit: z.string().trim().min(1, 'Measurement unit is required').max(60),
  preferredPrice: z.coerce.number().positive('Preferred price must be greater than 0').max(1000000).optional().nullable(),
  deliveryLocation: z.string().trim().min(2, 'Delivery location is required').max(250),
  deliveryDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid delivery date is required'),
  qualityRequirements: z.string().trim().max(500).optional().nullable(),
  instructions: z.string().trim().max(1000).optional().nullable(),
  offerDeadline: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid offer deadline is required'),
  status: z.enum(['DRAFT', 'OPEN']).default('OPEN'),
  attachments: z.array(attachmentInputSchema).max(3).optional(),
});

const updateRequestSchema = createRequestSchema.partial();

const submitOfferSchema = z.object({
  offeredQuantity: z.coerce.number().int().positive('Offered quantity must be greater than 0').max(1000000),
  pricePerUnit: z.coerce.number().positive('Price per unit must be greater than 0').max(1000000),
  qualityGrade: z.string().trim().min(2, 'Quality grade is required').max(120),
  farmLocation: z.string().trim().min(2, 'Farm location is required').max(200),
  deliveryMethod: z.enum(['PICKUP', 'DELIVERY']).default('DELIVERY'),
  deliveryArrangements: z.string().trim().min(3, 'Delivery arrangements are required').max(500),
  estimatedDeliveryDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid estimated delivery date is required'),
  notes: z.string().trim().max(1000).optional().nullable(),
  attachments: z.array(attachmentInputSchema).max(3).optional(),
});

const updateOfferSchema = submitOfferSchema.partial();

const acceptOfferSchema = z.object({
  acceptedQuantity: z.coerce.number().int().positive('Accepted quantity must be greater than 0').optional(),
});

const offerMessageSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(1000),
  proposedPrice: z.coerce.number().positive('Proposed price must be positive').max(1000000).optional().nullable(),
  proposedQuantity: z.coerce.number().int().positive('Proposed quantity must be positive').max(1000000).optional().nullable(),
});

/**
 * Lazily mark overdue OPEN / PARTIALLY_FULFILLED requests as EXPIRED
 * and expire their unaccepted offers.
 */
async function expireOverdueRequests() {
  try {
    if (!prisma.produceRequest?.findMany || !prisma.produceRequest?.updateMany) return;
    const now = new Date();
    const overdue = await prisma.produceRequest.findMany({
      where: {
        status: { in: ['OPEN', 'PARTIALLY_FULFILLED'] },
        offerDeadline: { lt: now },
      },
      select: { id: true },
    });
    if (overdue.length === 0) return;
    const overdueIds = overdue.map((r) => r.id);

    await prisma.produceRequest.updateMany({
      where: { id: { in: overdueIds } },
      data: { status: 'EXPIRED' },
    });
    if (prisma.supplyOffer?.updateMany) {
      await prisma.supplyOffer.updateMany({
        where: {
          requestId: { in: overdueIds },
          status: { in: ['PENDING', 'UNDER_NEGOTIATION'] },
        },
        data: { status: 'EXPIRED' },
      });
    }
  } catch (err) {
    console.error('[EXPIRE OVERDUE REQUESTS ERROR]', err.message);
  }
}

/**
 * POST /api/v1/requests
 * Verified vendor creates a DRAFT or OPEN produce request.
 */
async function createRequest(req, res, next) {
  try {
    const data = createRequestSchema.parse(req.body);
    const validatedAttachments = validateAttachments(data.attachments);

    const deliveryDate = new Date(data.deliveryDate);
    const offerDeadline = new Date(data.offerDeadline);
    const now = new Date();

    if (data.status === 'OPEN' && offerDeadline <= now) {
      throw createError(400, 'Offer submission deadline must be in the future');
    }
    if (deliveryDate < offerDeadline) {
      throw createError(400, 'Required delivery date must be on or after the offer submission deadline');
    }

    let catalogProductId = null;
    if (data.catalogProductId) {
      const product = await prisma.product.findUnique({
        where: { id: data.catalogProductId },
        select: { id: true },
      });
      if (!product) {
        throw createError(400, 'Selected catalogue product was not found');
      }
      catalogProductId = product.id;
    }

    const created = await prisma.produceRequest.create({
      data: {
        reference: generateRequestRef(),
        vendorId: req.user.id,
        catalogProductId,
        produceName: data.produceName,
        category: data.category,
        requestedQuantity: data.requestedQuantity,
        unit: data.unit,
        preferredPrice: data.preferredPrice ?? null,
        deliveryLocation: data.deliveryLocation,
        deliveryDate,
        qualityRequirements: data.qualityRequirements || null,
        instructions: data.instructions || null,
        offerDeadline,
        status: data.status,
        ...(validatedAttachments.length > 0 && {
          attachments: {
            create: validatedAttachments.map((att) => ({
              uploadedById: req.user.id,
              fileName: att.fileName,
              mimeType: att.mimeType,
              sizeBytes: att.sizeBytes,
              dataUrl: att.dataUrl,
            })),
          },
        }),
      },
      include: {
        attachments: true,
        _count: { select: { offers: true } },
      },
    });

    if (created.status === 'OPEN') {
      await notifyApprovedFarmers({
        type: 'NEW_BUYER_REQUEST',
        title: 'New Buyer Produce Request',
        message: `${req.user.profile?.businessName || 'A verified food vendor'} requested ${created.requestedQuantity} ${created.unit} of ${created.produceName} (${created.deliveryLocation}).`,
        link: `/requests/${created.id}`,
      });
    }

    res.status(201).json({
      success: true,
      message: created.status === 'OPEN' ? 'Produce request published!' : 'Produce request saved as draft.',
      data: { request: created },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/requests/my
 * Vendor lists their own produce requests.
 */
async function getMyRequests(req, res, next) {
  try {
    await expireOverdueRequests();

    const { status, search, page = '1', limit = '20' } = req.query;
    const pageNum = parsePositiveInt(page, 1);
    const limitNum = parsePositiveInt(limit, 20, 50);
    const skip = (pageNum - 1) * limitNum;

    const where = { vendorId: req.user.id };
    if (status) {
      const norm = String(status).toUpperCase();
      if (!VALID_REQUEST_STATUSES.includes(norm)) {
        throw createError(400, `Invalid status filter. Must be one of: ${VALID_REQUEST_STATUSES.join(', ')}`);
      }
      where.status = norm;
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { produceName: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
        { reference: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [requests, total] = await Promise.all([
      prisma.produceRequest.findMany({
        where,
        include: {
          attachments: { select: { id: true, fileName: true, mimeType: true, dataUrl: true } },
          _count: { select: { offers: true, allocations: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.produceRequest.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        requests,
        pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/requests/open
 * Approved farmers browse open & partially-fulfilled buyer requests.
 * NEVER exposes private vendor contact info (email / phone / contactName).
 */
async function getOpenRequests(req, res, next) {
  try {
    await expireOverdueRequests();

    const { search, category, location, minQty, maxQty, deliveryBefore, page = '1', limit = '20' } = req.query;
    const pageNum = parsePositiveInt(page, 1);
    const limitNum = parsePositiveInt(limit, 20, 50);
    const skip = (pageNum - 1) * limitNum;

    const where = {
      status: { in: ['OPEN', 'PARTIALLY_FULFILLED'] },
      offerDeadline: { gt: new Date() },
    };

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { produceName: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
        { reference: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (category && String(category).trim()) {
      where.category = { equals: String(category).trim(), mode: 'insensitive' };
    }
    if (location && String(location).trim()) {
      where.deliveryLocation = { contains: String(location).trim(), mode: 'insensitive' };
    }
    if (minQty || maxQty) {
      where.requestedQuantity = {};
      if (minQty && !Number.isNaN(Number(minQty))) {
        where.requestedQuantity.gte = Math.max(1, Number.parseInt(minQty, 10));
      }
      if (maxQty && !Number.isNaN(Number(maxQty))) {
        where.requestedQuantity.lte = Math.max(1, Number.parseInt(maxQty, 10));
      }
    }
    if (deliveryBefore && !Number.isNaN(Date.parse(deliveryBefore))) {
      where.deliveryDate = { lte: new Date(deliveryBefore) };
    }

    const [requests, total] = await Promise.all([
      prisma.produceRequest.findMany({
        where,
        select: {
          id: true,
          reference: true,
          produceName: true,
          category: true,
          requestedQuantity: true,
          allocatedQuantity: true,
          unit: true,
          preferredPrice: true,
          deliveryLocation: true,
          deliveryDate: true,
          qualityRequirements: true,
          offerDeadline: true,
          status: true,
          createdAt: true,
          // Public/non-sensitive vendor info ONLY (never email or phone!)
          vendor: {
            select: {
              id: true,
              approvalStatus: true,
              profile: {
                select: {
                  businessName: true,
                  location: true,
                },
              },
            },
          },
          attachments: {
            select: { id: true, fileName: true, mimeType: true, dataUrl: true },
            take: 1,
          },
          offers: {
            where: { farmerId: req.user.id },
            select: { id: true, status: true, offeredQuantity: true, pricePerUnit: true },
          },
          _count: { select: { offers: true } },
        },
        orderBy: [{ offerDeadline: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limitNum,
      }),
      prisma.produceRequest.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        requests: requests.map((r) => ({
          ...r,
          remainingQuantity: Math.max(0, r.requestedQuantity - r.allocatedQuantity),
          myOffer: r.offers?.[0] || null,
          offers: undefined,
        })),
        pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/requests/:id
 * Role-scoped request detail:
 * - Vendor owner & Admin see full offers + comparison metrics (farmer verification & completed orders).
 * - Approved Farmer sees requirements (no private vendor phone/email) + only their own offers.
 */
async function getRequestById(req, res, next) {
  try {
    await expireOverdueRequests();

    const baseRequest = await prisma.produceRequest.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        vendorId: true,
        status: true,
      },
    });

    if (!baseRequest) {
      throw createError(404, 'Produce request not found');
    }

    const isOwnerVendor = req.user.role === 'RETAILER' && baseRequest.vendorId === req.user.id;
    const isAdmin = req.user.role === 'ADMIN';
    const isFarmer = req.user.role === 'WHOLESALER';

    if (req.user.role === 'RETAILER' && !isOwnerVendor) {
      throw createError(403, 'Forbidden: you can only view your own produce requests');
    }

    if (isFarmer && baseRequest.status === 'DRAFT') {
      throw createError(404, 'Produce request not found');
    }

    const request = await prisma.produceRequest.findUnique({
      where: { id: req.params.id },
      include: {
        vendor: {
          select: {
            id: true,
            approvalStatus: true,
            profile: {
              select: {
                businessName: true,
                location: true,
                ...(isOwnerVendor || isAdmin ? { contactName: true, phone: true } : {}),
              },
            },
          },
        },
        catalogProduct: {
          select: { id: true, name: true, category: true, unit: true, price: true },
        },
        attachments: {
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true, dataUrl: true, createdAt: true },
        },
        offers: {
          ...(isFarmer ? { where: { farmerId: req.user.id } } : {}),
          include: {
            farmer: {
              select: {
                id: true,
                approvalStatus: true,
                profile: {
                  select: {
                    businessName: true,
                    supplierType: true,
                    location: true,
                    contactName: true,
                    ...(isOwnerVendor || isAdmin ? { phone: true } : {}),
                  },
                },
              },
            },
            attachments: {
              select: { id: true, fileName: true, mimeType: true, sizeBytes: true, dataUrl: true },
            },
            allocation: {
              include: {
                order: {
                  select: { id: true, reference: true, status: true, paymentStatus: true, subtotal: true },
                },
              },
            },
            messages: {
              include: {
                sender: {
                  select: {
                    id: true,
                    role: true,
                    profile: { select: { businessName: true, contactName: true } },
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    // Enrich offers with real farmer completed order counts (real marketplace trust metric)
    let completedByFarmer = {};
    if (request.offers.length > 0 && prisma.order?.groupBy) {
      const farmerIds = [...new Set(request.offers.map((o) => o.farmerId))];
      const completedCounts = await prisma.order.groupBy({
        by: ['wholesalerId'],
        where: { wholesalerId: { in: farmerIds }, status: 'COMPLETED' },
        _count: { _all: true },
      });
      completedByFarmer = Object.fromEntries(
        completedCounts.map((c) => [c.wholesalerId, c._count._all])
      );
    }

    const enrichedOffers = request.offers.map((o) => ({
      ...o,
      farmerCompletedOrders: completedByFarmer[o.farmerId] || 0,
    }));

    res.json({
      success: true,
      data: {
        request: {
          ...request,
          remainingQuantity: Math.max(0, request.requestedQuantity - request.allocatedQuantity),
          offers: enrichedOffers,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/requests/:id
 * Vendor updates a DRAFT or unallocated OPEN request (can also publish DRAFT -> OPEN).
 */
async function updateRequest(req, res, next) {
  try {
    const data = updateRequestSchema.parse(req.body);
    const existing = await prisma.produceRequest.findUnique({ where: { id: req.params.id } });

    if (!existing) throw createError(404, 'Produce request not found');
    if (existing.vendorId !== req.user.id) throw createError(403, 'Forbidden');

    if (!['DRAFT', 'OPEN'].includes(existing.status)) {
      throw createError(400, `Cannot edit request in status "${existing.status}"`);
    }
    if (existing.status === 'OPEN' && existing.allocatedQuantity > 0) {
      throw createError(400, 'Cannot edit a request after offers have already been accepted');
    }

    const nextDeadline = data.offerDeadline ? new Date(data.offerDeadline) : existing.offerDeadline;
    const nextDelivery = data.deliveryDate ? new Date(data.deliveryDate) : existing.deliveryDate;
    const nextStatus = data.status || existing.status;

    if (nextStatus === 'OPEN' && nextDeadline <= new Date()) {
      throw createError(400, 'Offer submission deadline must be in the future to publish');
    }
    if (nextDelivery < nextDeadline) {
      throw createError(400, 'Required delivery date must be on or after the offer deadline');
    }

    const validatedAttachments = data.attachments ? validateAttachments(data.attachments) : null;

    const updated = await prisma.produceRequest.update({
      where: { id: req.params.id },
      data: {
        ...(data.produceName !== undefined && { produceName: data.produceName }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.requestedQuantity !== undefined && { requestedQuantity: data.requestedQuantity }),
        ...(data.unit !== undefined && { unit: data.unit }),
        ...(data.preferredPrice !== undefined && { preferredPrice: data.preferredPrice }),
        ...(data.deliveryLocation !== undefined && { deliveryLocation: data.deliveryLocation }),
        ...(data.deliveryDate !== undefined && { deliveryDate: nextDelivery }),
        ...(data.qualityRequirements !== undefined && { qualityRequirements: data.qualityRequirements }),
        ...(data.instructions !== undefined && { instructions: data.instructions }),
        ...(data.offerDeadline !== undefined && { offerDeadline: nextDeadline }),
        ...(data.status !== undefined && { status: data.status }),
        ...(validatedAttachments && validatedAttachments.length > 0
          ? {
              attachments: {
                create: validatedAttachments.map((att) => ({
                  uploadedById: req.user.id,
                  fileName: att.fileName,
                  mimeType: att.mimeType,
                  sizeBytes: att.sizeBytes,
                  dataUrl: att.dataUrl,
                })),
              },
            }
          : {}),
      },
      include: { attachments: true, _count: { select: { offers: true } } },
    });

    if (existing.status === 'DRAFT' && updated.status === 'OPEN') {
      await notifyApprovedFarmers({
        type: 'NEW_BUYER_REQUEST',
        title: 'New Buyer Produce Request',
        message: `${req.user.profile?.businessName || 'A verified food vendor'} requested ${updated.requestedQuantity} ${updated.unit} of ${updated.produceName} (${updated.deliveryLocation}).`,
        link: `/requests/${updated.id}`,
      });
    }

    res.json({ success: true, message: 'Produce request updated', data: { request: updated } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/requests/:id/cancel
 * Vendor cancels an eligible produce request and notifies farmers with open offers.
 */
async function cancelRequest(req, res, next) {
  try {
    const existing = await prisma.produceRequest.findUnique({
      where: { id: req.params.id },
      include: {
        offers: {
          where: { status: { in: ['PENDING', 'UNDER_NEGOTIATION'] } },
          select: { id: true, farmerId: true },
        },
      },
    });

    if (!existing) throw createError(404, 'Produce request not found');
    if (existing.vendorId !== req.user.id) throw createError(403, 'Forbidden');

    if (!['DRAFT', 'OPEN', 'PARTIALLY_FULFILLED'].includes(existing.status)) {
      throw createError(400, `Cannot cancel request in status "${existing.status}"`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.produceRequest.update({
        where: { id: req.params.id },
        data: { status: 'CANCELLED' },
      });
      await tx.supplyOffer.updateMany({
        where: {
          requestId: req.params.id,
          status: { in: ['PENDING', 'UNDER_NEGOTIATION'] },
        },
        data: { status: 'EXPIRED' },
      });
      return reqRow;
    });

    if (existing.offers.length > 0) {
      await createNotificationsBulk(
        existing.offers.map((o) => ({
          userId: o.farmerId,
          type: 'REQUEST_CANCELLED',
          title: 'Buyer Request Cancelled',
          message: `Request ${existing.reference} (${existing.produceName}) was cancelled by the vendor.`,
          link: `/requests/${existing.id}`,
        }))
      );
    }

    res.json({ success: true, message: 'Produce request cancelled', data: { request: updated } });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/requests/:id/offers
 * Verified farmer submits a full or partial-quantity supply offer.
 */
async function submitOffer(req, res, next) {
  try {
    await expireOverdueRequests();
    const data = submitOfferSchema.parse(req.body);
    const validatedAttachments = validateAttachments(data.attachments);

    const request = await prisma.produceRequest.findUnique({ where: { id: req.params.id } });
    if (!request) throw createError(404, 'Produce request not found');

    if (!['OPEN', 'PARTIALLY_FULFILLED'].includes(request.status)) {
      throw createError(400, `This request is no longer accepting offers (status: ${request.status})`);
    }
    if (new Date(request.offerDeadline) <= new Date()) {
      throw createError(400, 'Offer submission deadline has passed');
    }

    const remaining = request.requestedQuantity - request.allocatedQuantity;
    if (remaining <= 0) {
      throw createError(400, 'This produce request has already been fully fulfilled');
    }
    if (data.offeredQuantity > remaining) {
      throw createError(
        400,
        `Offered quantity (${data.offeredQuantity}) exceeds remaining requested quantity (${remaining} ${request.unit})`
      );
    }

    // Prevent duplicate active offers by same farmer on same request
    const duplicate = await prisma.supplyOffer.findFirst({
      where: {
        requestId: request.id,
        farmerId: req.user.id,
        status: { in: ['PENDING', 'UNDER_NEGOTIATION'] },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw createError(409, 'You already have an active offer for this request. You can update your existing offer instead.');
    }

    const totalValue = Number((data.offeredQuantity * data.pricePerUnit).toFixed(2));

    const offer = await prisma.supplyOffer.create({
      data: {
        requestId: request.id,
        farmerId: req.user.id,
        offeredQuantity: data.offeredQuantity,
        pricePerUnit: data.pricePerUnit,
        totalValue,
        qualityGrade: data.qualityGrade,
        farmLocation: data.farmLocation,
        deliveryMethod: data.deliveryMethod,
        deliveryArrangements: data.deliveryArrangements,
        estimatedDeliveryDate: new Date(data.estimatedDeliveryDate),
        notes: data.notes || null,
        status: 'PENDING',
        ...(validatedAttachments.length > 0 && {
          attachments: {
            create: validatedAttachments.map((att) => ({
              uploadedById: req.user.id,
              fileName: att.fileName,
              mimeType: att.mimeType,
              sizeBytes: att.sizeBytes,
              dataUrl: att.dataUrl,
            })),
          },
        }),
      },
      include: { attachments: true },
    });

    await createNotification({
      userId: request.vendorId,
      type: 'OFFER_SUBMITTED',
      title: 'New Supply Offer Received',
      message: `${req.user.profile?.businessName || 'A verified farmer'} offered ${offer.offeredQuantity} ${request.unit} of ${request.produceName} at GH₵ ${Number(offer.pricePerUnit).toFixed(2)}/${request.unit}.`,
      link: `/requests/${request.id}`,
    });

    res.status(201).json({
      success: true,
      message: 'Supply offer submitted successfully',
      data: { offer },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/requests/offers/my
 * Farmer lists their submitted supply offers.
 */
async function getMyOffers(req, res, next) {
  try {
    await expireOverdueRequests();

    const { status, page = '1', limit = '20' } = req.query;
    const pageNum = parsePositiveInt(page, 1);
    const limitNum = parsePositiveInt(limit, 20, 50);
    const skip = (pageNum - 1) * limitNum;

    const where = { farmerId: req.user.id };
    if (status) {
      const norm = String(status).toUpperCase();
      if (!VALID_OFFER_STATUSES.includes(norm)) {
        throw createError(400, `Invalid status filter. Must be one of: ${VALID_OFFER_STATUSES.join(', ')}`);
      }
      where.status = norm;
    }

    const [offers, total] = await Promise.all([
      prisma.supplyOffer.findMany({
        where,
        include: {
          request: {
            select: {
              id: true,
              reference: true,
              produceName: true,
              category: true,
              requestedQuantity: true,
              allocatedQuantity: true,
              unit: true,
              deliveryLocation: true,
              deliveryDate: true,
              offerDeadline: true,
              status: true,
              vendor: {
                select: {
                  profile: { select: { businessName: true, location: true } },
                },
              },
            },
          },
          allocation: {
            include: {
              order: {
                select: { id: true, reference: true, status: true, subtotal: true },
              },
            },
          },
          _count: { select: { messages: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.supplyOffer.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        offers,
        pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/requests/offers/:offerId
 * Farmer updates an eligible PENDING or UNDER_NEGOTIATION offer.
 */
async function updateOffer(req, res, next) {
  try {
    const data = updateOfferSchema.parse(req.body);
    const existing = await prisma.supplyOffer.findUnique({
      where: { id: req.params.offerId },
      include: { request: true },
    });

    if (!existing) throw createError(404, 'Supply offer not found');
    if (existing.farmerId !== req.user.id) throw createError(403, 'Forbidden');

    if (!['PENDING', 'UNDER_NEGOTIATION'].includes(existing.status)) {
      throw createError(400, `Cannot update offer in status "${existing.status}"`);
    }
    if (!['OPEN', 'PARTIALLY_FULFILLED'].includes(existing.request.status)) {
      throw createError(400, 'The associated produce request is no longer open');
    }

    const nextQty = data.offeredQuantity ?? existing.offeredQuantity;
    const nextPrice = data.pricePerUnit ?? Number(existing.pricePerUnit);
    const remaining = existing.request.requestedQuantity - existing.request.allocatedQuantity;

    if (nextQty > remaining) {
      throw createError(400, `Offered quantity exceeds remaining needed quantity (${remaining} ${existing.request.unit})`);
    }

    const validatedAttachments = data.attachments ? validateAttachments(data.attachments) : null;
    const totalValue = Number((nextQty * nextPrice).toFixed(2));

    const updated = await prisma.supplyOffer.update({
      where: { id: req.params.offerId },
      data: {
        ...(data.offeredQuantity !== undefined && { offeredQuantity: data.offeredQuantity }),
        ...(data.pricePerUnit !== undefined && { pricePerUnit: data.pricePerUnit }),
        totalValue,
        ...(data.qualityGrade !== undefined && { qualityGrade: data.qualityGrade }),
        ...(data.farmLocation !== undefined && { farmLocation: data.farmLocation }),
        ...(data.deliveryMethod !== undefined && { deliveryMethod: data.deliveryMethod }),
        ...(data.deliveryArrangements !== undefined && { deliveryArrangements: data.deliveryArrangements }),
        ...(data.estimatedDeliveryDate !== undefined && {
          estimatedDeliveryDate: new Date(data.estimatedDeliveryDate),
        }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(validatedAttachments && validatedAttachments.length > 0
          ? {
              attachments: {
                create: validatedAttachments.map((att) => ({
                  uploadedById: req.user.id,
                  fileName: att.fileName,
                  mimeType: att.mimeType,
                  sizeBytes: att.sizeBytes,
                  dataUrl: att.dataUrl,
                })),
              },
            }
          : {}),
      },
      include: { attachments: true },
    });

    await createNotification({
      userId: existing.request.vendorId,
      type: 'OFFER_UPDATED',
      title: 'Supply Offer Updated',
      message: `${req.user.profile?.businessName || 'A farmer'} updated their offer on ${existing.request.reference} (${nextQty} ${existing.request.unit} at GH₵ ${nextPrice.toFixed(2)}/${existing.request.unit}).`,
      link: `/requests/${existing.requestId}`,
    });

    res.json({ success: true, message: 'Supply offer updated', data: { offer: updated } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/requests/offers/:offerId/withdraw
 * Farmer withdraws an eligible PENDING or UNDER_NEGOTIATION offer.
 */
async function withdrawOffer(req, res, next) {
  try {
    const existing = await prisma.supplyOffer.findUnique({
      where: { id: req.params.offerId },
      include: { request: true },
    });

    if (!existing) throw createError(404, 'Supply offer not found');
    if (existing.farmerId !== req.user.id) throw createError(403, 'Forbidden');

    if (!['PENDING', 'UNDER_NEGOTIATION'].includes(existing.status)) {
      throw createError(400, `Cannot withdraw offer in status "${existing.status}"`);
    }

    const updated = await prisma.supplyOffer.update({
      where: { id: req.params.offerId },
      data: { status: 'WITHDRAWN' },
    });

    await createNotification({
      userId: existing.request.vendorId,
      type: 'OFFER_WITHDRAWN',
      title: 'Supply Offer Withdrawn',
      message: `${req.user.profile?.businessName || 'A farmer'} withdrew their offer on ${existing.request.reference} (${existing.request.produceName}).`,
      link: `/requests/${existing.requestId}`,
    });

    res.json({ success: true, message: 'Supply offer withdrawn', data: { offer: updated } });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/requests/offers/:offerId/messages
 * Vendor or Farmer posts a negotiation message on an eligible offer.
 */
async function addOfferMessage(req, res, next) {
  try {
    const data = offerMessageSchema.parse(req.body);
    const offer = await prisma.supplyOffer.findUnique({
      where: { id: req.params.offerId },
      include: { request: true },
    });

    if (!offer) throw createError(404, 'Supply offer not found');

    const isVendor = req.user.role === 'RETAILER' && offer.request.vendorId === req.user.id;
    const isFarmer = req.user.role === 'WHOLESALER' && offer.farmerId === req.user.id;
    if (!isVendor && !isFarmer) {
      throw createError(403, 'Forbidden: you are not a party to this offer');
    }

    if (!['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status)) {
      throw createError(400, `Negotiation is closed for offers in status "${offer.status}"`);
    }

    const msg = await prisma.$transaction(async (tx) => {
      if (offer.status === 'PENDING') {
        await tx.supplyOffer.update({
          where: { id: offer.id },
          data: { status: 'UNDER_NEGOTIATION' },
        });
      }

      return tx.offerMessage.create({
        data: {
          requestId: offer.requestId,
          offerId: offer.id,
          senderId: req.user.id,
          message: data.message,
          proposedPrice: data.proposedPrice ?? null,
          proposedQuantity: data.proposedQuantity ?? null,
        },
        include: {
          sender: {
            select: {
              id: true,
              role: true,
              profile: { select: { businessName: true, contactName: true } },
            },
          },
        },
      });
    });

    const recipientId = isVendor ? offer.farmerId : offer.request.vendorId;
    await createNotification({
      userId: recipientId,
      type: 'OFFER_NEGOTIATION',
      title: 'New Negotiation Message',
      message: `${req.user.profile?.businessName || 'Counterparty'} sent a negotiation update on ${offer.request.reference} (${offer.request.produceName}).`,
      link: `/requests/${offer.requestId}`,
    });

    res.status(201).json({
      success: true,
      message: 'Negotiation message sent',
      data: { message: msg },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/requests/offers/:offerId/reject
 * Vendor rejects a farmer's supply offer.
 */
async function rejectOffer(req, res, next) {
  try {
    const offer = await prisma.supplyOffer.findUnique({
      where: { id: req.params.offerId },
      include: { request: true },
    });

    if (!offer) throw createError(404, 'Supply offer not found');
    if (offer.request.vendorId !== req.user.id) {
      throw createError(403, 'Forbidden: only the requesting vendor can reject offers');
    }
    if (!['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status)) {
      throw createError(400, `Cannot reject offer in status "${offer.status}"`);
    }

    const updated = await prisma.supplyOffer.update({
      where: { id: offer.id },
      data: { status: 'REJECTED' },
    });

    await createNotification({
      userId: offer.farmerId,
      type: 'OFFER_REJECTED',
      title: 'Supply Offer Declined',
      message: `Your offer on ${offer.request.reference} (${offer.request.produceName}) was not selected by the vendor.`,
      link: `/requests/${offer.requestId}`,
    });

    res.json({ success: true, message: 'Offer rejected', data: { offer: updated } });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/requests/offers/:offerId/accept
 * Transactional, concurrency-safe & idempotent offer acceptance:
 *  - Prevents duplicate orders on repeated clicks
 *  - Prevents over-allocation beyond ProduceRequest.requestedQuantity
 *  - Creates linked procurement Order + OrderItem + OfferAllocation
 *  - Transitions ProduceRequest to PARTIALLY_FULFILLED or FULFILLED
 */
async function acceptOffer(req, res, next) {
  try {
    const { acceptedQuantity: requestedAcceptQty } = acceptOfferSchema.parse(req.body || {});

    const result = await prisma.$transaction(async (tx) => {
      const offer = await tx.supplyOffer.findUnique({
        where: { id: req.params.offerId },
        include: {
          request: true,
          allocation: true,
        },
      });

      if (!offer) throw createError(404, 'Supply offer not found');

      if (offer.request.vendorId !== req.user.id) {
        throw createError(403, 'Forbidden: only the requesting vendor can accept offers');
      }

      // Idempotency guard: prevent duplicate orders on repeated acceptance
      if (offer.status === 'ACCEPTED' || offer.allocation) {
        throw createError(409, 'This offer has already been accepted and converted into an order');
      }

      if (!['PENDING', 'UNDER_NEGOTIATION'].includes(offer.status)) {
        throw createError(400, `Cannot accept offer in status "${offer.status}"`);
      }

      // Row-level lock on ProduceRequest to prevent concurrent over-allocation
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT "id" FROM public."ProduceRequest" WHERE "id" = ${offer.requestId} FOR UPDATE`;
      }

      const lockedRequest = await tx.produceRequest.findUnique({
        where: { id: offer.requestId },
      });

      if (!lockedRequest || !['OPEN', 'PARTIALLY_FULFILLED'].includes(lockedRequest.status)) {
        throw createError(400, `Request is no longer accepting offers (status: ${lockedRequest?.status || 'unknown'})`);
      }
      if (new Date(lockedRequest.offerDeadline) <= new Date()) {
        throw createError(400, 'Request offer deadline has expired');
      }

      const remaining = lockedRequest.requestedQuantity - lockedRequest.allocatedQuantity;
      const qtyToAccept = requestedAcceptQty ?? offer.offeredQuantity;

      if (qtyToAccept <= 0) {
        throw createError(400, 'Accepted quantity must be greater than 0');
      }
      if (qtyToAccept > offer.offeredQuantity) {
        throw createError(400, `Accepted quantity (${qtyToAccept}) cannot exceed offered quantity (${offer.offeredQuantity})`);
      }
      if (qtyToAccept > remaining) {
        throw createError(
          409,
          `Allocation would exceed requested quantity. Remaining needed: ${remaining} ${lockedRequest.unit}`
        );
      }

      // Atomically claim the offer (guards against concurrent accepts on the same offer)
      const claimedOffer = await tx.supplyOffer.updateMany({
        where: {
          id: offer.id,
          status: { in: ['PENDING', 'UNDER_NEGOTIATION'] },
        },
        data: { status: 'ACCEPTED' },
      });
      if (claimedOffer.count === 0) {
        throw createError(409, 'Offer was already processed concurrently');
      }

      const unitPrice = Number(offer.pricePerUnit);
      const agreedTotal = Number((unitPrice * qtyToAccept).toFixed(2));
      const newAllocated = lockedRequest.allocatedQuantity + qtyToAccept;
      const nextRequestStatus =
        newAllocated >= lockedRequest.requestedQuantity ? 'FULFILLED' : 'PARTIALLY_FULFILLED';

      // Create procurement Order using existing order infrastructure
      const order = await tx.order.create({
        data: {
          reference: generateOrderRef(),
          retailerId: lockedRequest.vendorId,
          wholesalerId: offer.farmerId,
          status: 'PENDING',
          paymentStatus: 'UNPAID',
          deliveryMethod: offer.deliveryMethod,
          deliveryAddress: lockedRequest.deliveryLocation,
          notes: `Procurement from Request ${lockedRequest.reference} — Grade: ${offer.qualityGrade}. ${offer.deliveryArrangements}`,
          subtotal: agreedTotal.toFixed(2),
          produceRequestId: lockedRequest.id,
          supplyOfferId: offer.id,
          items: {
            create: [
              {
                productId: lockedRequest.catalogProductId || null,
                productName: lockedRequest.produceName,
                productUnit: lockedRequest.unit,
                priceAtOrder: unitPrice.toFixed(2),
                quantity: qtyToAccept,
              },
            ],
          },
        },
        include: { items: true },
      });

      const allocation = await tx.offerAllocation.create({
        data: {
          requestId: lockedRequest.id,
          offerId: offer.id,
          orderId: order.id,
          allocatedQuantity: qtyToAccept,
          unitPrice: unitPrice.toFixed(2),
          totalValue: agreedTotal.toFixed(2),
          acceptedById: req.user.id,
        },
      });

      const updatedRequest = await tx.produceRequest.update({
        where: { id: lockedRequest.id },
        data: {
          allocatedQuantity: newAllocated,
          status: nextRequestStatus,
        },
      });

      // If request is now fully fulfilled, expire remaining unaccepted offers
      let expiredFarmerIds = [];
      if (nextRequestStatus === 'FULFILLED') {
        const remainingOffers = await tx.supplyOffer.findMany({
          where: {
            requestId: lockedRequest.id,
            id: { not: offer.id },
            status: { in: ['PENDING', 'UNDER_NEGOTIATION'] },
          },
          select: { id: true, farmerId: true },
        });
        if (remainingOffers.length > 0) {
          expiredFarmerIds = [...new Set(remainingOffers.map((o) => o.farmerId))];
          await tx.supplyOffer.updateMany({
            where: { id: { in: remainingOffers.map((o) => o.id) } },
            data: { status: 'EXPIRED' },
          });
        }
      }

      return {
        offerId: offer.id,
        farmerId: offer.farmerId,
        order,
        allocation,
        request: updatedRequest,
        expiredFarmerIds,
      };
    });

    // Notify accepted farmer with direct link to their new procurement order
    await createNotification({
      userId: result.farmerId,
      type: 'OFFER_ACCEPTED',
      title: 'Supply Offer Accepted!',
      message: `Your offer for ${result.allocation.allocatedQuantity} ${result.request.unit} of ${result.request.produceName} was accepted. Procurement Order ${result.order.reference} has been created.`,
      link: `/orders/${result.order.id}`,
    });

    // Notify other farmers if the request became completely fulfilled
    if (result.expiredFarmerIds.length > 0) {
      await createNotificationsBulk(
        result.expiredFarmerIds.map((fid) => ({
          userId: fid,
          type: 'REQUEST_FULFILLED',
          title: 'Buyer Request Fulfilled',
          message: `Request ${result.request.reference} (${result.request.produceName}) has been fully fulfilled.`,
          link: `/requests/${result.request.id}`,
        }))
      );
    }

    res.status(201).json({
      success: true,
      message: `Offer accepted! Procurement order ${result.order.reference} created.`,
      data: {
        order: result.order,
        allocation: result.allocation,
        request: result.request,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createRequest,
  getMyRequests,
  getOpenRequests,
  getRequestById,
  updateRequest,
  cancelRequest,
  submitOffer,
  getMyOffers,
  updateOffer,
  withdrawOffer,
  addOfferMessage,
  rejectOffer,
  acceptOffer,
  generateRequestRef,
};
