import { Exchange, Listing } from '../models/index.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';

/**
 * Enriches an in-memory exchange record with populated listing, generator, and utilizer info
 * so responses match Mongoose `.populate(...)` payloads.
 */
const enrichMemoryExchange = (ex) => {
  const listingId = ex.listing?._id || ex.listing;
  const genId = ex.generator?._id || ex.generator;
  const utilId = ex.utilizer?._id || ex.utilizer;

  const listingObj = memoryStore.listings.find(l => String(l._id) === String(listingId));
  const genUser = memoryStore.users.find(u => String(u._id) === String(genId));
  const utilUser = memoryStore.users.find(u => String(u._id) === String(utilId));

  return {
    ...ex,
    listing: listingObj
      ? {
          _id: listingObj._id,
          title: listingObj.title,
          wasteType: listingObj.wasteType,
          pricePerKg: listingObj.pricePerKg,
          location: listingObj.location,
          images: listingObj.images,
        }
      : ex.listing,
    generator: genUser
      ? {
          _id: genUser._id,
          name: genUser.name,
          phone: genUser.phone,
          organization: genUser.organization,
          email: genUser.email,
          location: genUser.location,
        }
      : (listingObj?.generator || ex.generator),
    utilizer: utilUser
      ? {
          _id: utilUser._id,
          name: utilUser.name,
          phone: utilUser.phone,
          organization: utilUser.organization,
          email: utilUser.email,
          location: utilUser.location,
        }
      : ex.utilizer,
  };
};

/**
 * @desc    Create a new exchange / waste pickup request
 * @route   POST /api/exchanges
 * @access  Private (Waste Utilizers & Admins)
 */
export const createExchangeRequest = async (req, res) => {
  try {
    const { listingId, quantityKg, proposedPickupDate, deliveryMethod, notes, proposedPricePerKg } = req.body;
    const pickupDateValue = proposedPickupDate || new Date(Date.now() + 86400000 * 3).toISOString();

    if (!listingId || !quantityKg) {
      return res.status(400).json({
        success: false,
        message: 'Please provide listingId and quantityKg',
      });
    }

    if (!isDBConnected()) {
      const listing = memoryStore.listings.find(l => String(l._id) === String(listingId));
      if (!listing) {
        return res.status(404).json({
          success: false,
          message: 'Listing not found',
        });
      }
      if (listing.status !== 'available' && listing.status !== 'reserved') {
        return res.status(400).json({
          success: false,
          message: `This listing is currently ${listing.status} and cannot accept requests`,
        });
      }

      const genId = String(listing.generator?._id || listing.generator);
      if (genId === String(req.user._id)) {
        return res.status(400).json({
          success: false,
          message: 'You cannot request waste from your own listing',
        });
      }

      const requestedQty = Number(quantityKg);
      if (!Number.isFinite(requestedQty) || requestedQty < 1) {
        return res.status(400).json({
          success: false,
          message: 'Requested quantity must be at least 1 kg',
        });
      }
      if (requestedQty > listing.availableQuantityKg) {
        return res.status(400).json({
          success: false,
          message: `Requested quantity (${requestedQty} kg) exceeds available stock (${listing.availableQuantityKg} kg)`,
        });
      }

      const basePrice = Number(listing.pricePerKg || 0);
      const customOffer = proposedPricePerKg !== undefined && proposedPricePerKg !== '' && proposedPricePerKg !== null
        ? Number(proposedPricePerKg)
        : undefined;
      const initialMessages = [];
      if (customOffer !== undefined && Number.isFinite(customOffer) && customOffer >= 0 && customOffer !== basePrice) {
        initialMessages.push({
          senderId: String(req.user._id),
          senderName: req.user.name || 'Buyer',
          senderRole: req.user.role || 'utilizer',
          text: notes || `Proposed offer: ₹${customOffer}/kg for ${requestedQty} kg.`,
          proposedPricePerKg: customOffer,
          createdAt: new Date().toISOString(),
        });
      } else if (notes) {
        initialMessages.push({
          senderId: String(req.user._id),
          senderName: req.user.name || 'Buyer',
          senderRole: req.user.role || 'utilizer',
          text: notes,
          createdAt: new Date().toISOString(),
        });
      }

      const exchange = {
        _id: 'exch_' + Date.now(),
        listing: listing._id,
        generator: genId,
        utilizer: String(req.user._id),
        quantityKg: requestedQty,
        unitPrice: basePrice,
        proposedPricePerKg: customOffer,
        totalAmount: requestedQty * basePrice,
        proposedPickupDate: new Date(pickupDateValue).toISOString(),
        deliveryMethod: deliveryMethod || 'self_pickup',
        notes,
        messages: initialMessages,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      memoryStore.exchanges.unshift(exchange);
      persistMemoryStore();
      return res.status(201).json({
        success: true,
        message: 'Exchange request submitted to the waste generator',
        data: enrichMemoryExchange(exchange),
      });
    }

    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({
        success: false,
        message: 'Listing not found',
      });
    }

    if (listing.status !== 'available' && listing.status !== 'reserved') {
      return res.status(400).json({
        success: false,
        message: `This listing is currently ${listing.status} and cannot accept requests`,
      });
    }

    // Prevent farmer from buying their own listing
    if (listing.generator.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'You cannot request waste from your own listing',
      });
    }

    const requestedQty = Number(quantityKg);
    if (requestedQty > listing.availableQuantityKg) {
      return res.status(400).json({
        success: false,
        message: `Requested quantity (${requestedQty} kg) exceeds available stock (${listing.availableQuantityKg} kg)`,
      });
    }

    const exchange = await Exchange.create({
      listing: listing._id,
      generator: listing.generator,
      utilizer: req.user._id,
      quantityKg: requestedQty,
      unitPrice: listing.pricePerKg,
      totalAmount: requestedQty * listing.pricePerKg,
      proposedPickupDate: new Date(proposedPickupDate),
      deliveryMethod: deliveryMethod || 'self_pickup',
      notes,
      status: 'pending',
    });

    const populatedExchange = await Exchange.findById(exchange._id)
      .populate('listing', 'title wasteType pricePerKg location images')
      .populate('generator', 'name phone organization email location')
      .populate('utilizer', 'name phone organization email location');

    return res.status(201).json({
      success: true,
      message: 'Exchange request submitted to the waste generator',
      data: populatedExchange || exchange,
    });
  } catch (error) {
    console.error('Create exchange error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error creating exchange request',
    });
  }
};

/**
 * @desc    Get user's exchanges (as farmer or buyer)
 * @route   GET /api/exchanges/my
 * @access  Private
 */
export const getMyExchanges = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const { role } = req.query;
      const userId = String(req.user._id);
      const isAdmin = req.user.role === 'admin';

      const filtered = memoryStore.exchanges.filter((ex) => {
        if (isAdmin && !role) return true;
        const genId = String(ex.generator?._id || ex.generator);
        const utilId = String(ex.utilizer?._id || ex.utilizer);
        if (role === 'generator') return genId === userId;
        if (role === 'utilizer') return utilId === userId;
        return genId === userId || utilId === userId;
      });

      const enriched = filtered.map(enrichMemoryExchange);
      return res.status(200).json({
        success: true,
        count: enriched.length,
        data: enriched,
      });
    }

    const { role } = req.query; // optional filter: 'generator' or 'utilizer'
    let query = {};

    if (role === 'generator') {
      query = { generator: req.user._id };
    } else if (role === 'utilizer') {
      query = { utilizer: req.user._id };
    } else {
      query = {
        $or: [{ generator: req.user._id }, { utilizer: req.user._id }],
      };
    }

    const exchanges = await Exchange.find(query)
      .populate('listing', 'title wasteType pricePerKg location images')
      .populate('generator', 'name phone organization email location')
      .populate('utilizer', 'name phone organization email location')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: exchanges.length,
      data: exchanges,
    });
  } catch (error) {
    console.error('Get my exchanges error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving exchanges',
    });
  }
};

/**
 * @desc    Get single exchange by ID
 * @route   GET /api/exchanges/:id
 * @access  Private (Participants or Admin only)
 */
export const getExchangeById = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const ex = memoryStore.exchanges.find(e => String(e._id) === String(req.params.id));
      if (!ex) {
        return res.status(404).json({ success: false, message: 'Exchange request not found' });
      }
      const userId = String(req.user._id);
      const genId = String(ex.generator?._id || ex.generator);
      const utilId = String(ex.utilizer?._id || ex.utilizer);
      if (genId !== userId && utilId !== userId && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Not authorized to view this exchange details' });
      }
      return res.status(200).json({ success: true, data: enrichMemoryExchange(ex) });
    }

    const exchange = await Exchange.findById(req.params.id)
      .populate('listing')
      .populate('generator', 'name phone organization email location')
      .populate('utilizer', 'name phone organization email location');

    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found',
      });
    }

    // Verify authorized user
    const isGenerator = exchange.generator._id.toString() === req.user._id.toString();
    const isUtilizer = exchange.utilizer._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isGenerator && !isUtilizer && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this exchange details',
      });
    }

    return res.status(200).json({
      success: true,
      data: exchange,
    });
  } catch (error) {
    console.error('Get exchange by ID error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving exchange',
    });
  }
};

/**
 * @desc    Update exchange status (accept, reject, in_transit, complete, cancel)
 * @route   PATCH /api/exchanges/:id/status
 * @access  Private
 */
export const updateExchangeStatus = async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;
    const validStatuses = ['pending', 'accepted', 'rejected', 'in_transit', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `${status} is not a valid exchange status`,
      });
    }

    if (!isDBConnected()) {
      const exchange = memoryStore.exchanges.find(e => String(e._id) === String(req.params.id));
      if (!exchange) {
        return res.status(404).json({ success: false, message: 'Exchange request not found' });
      }

      const userId = String(req.user._id);
      const genId = String(exchange.generator?._id || exchange.generator);
      const utilId = String(exchange.utilizer?._id || exchange.utilizer);
      const isGenerator = genId === userId;
      const isUtilizer = utilId === userId;
      const isAdmin = req.user.role === 'admin';
      const prevStatus = exchange.status;

      if ((status === 'accepted' || status === 'rejected' || status === 'in_transit') && !isGenerator && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Only the waste generator (farmer) can update this exchange status',
        });
      }
      if (status === 'cancelled' && !isUtilizer && !isGenerator && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Not authorized to cancel this request' });
      }
      if (status === 'completed' && !isGenerator && !isUtilizer && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Not authorized to mark this exchange completed' });
      }

      const listingId = String(exchange.listing?._id || exchange.listing);
      const listing = memoryStore.listings.find(l => String(l._id) === listingId);
      if (listing) {
        if (status === 'accepted' && prevStatus !== 'accepted') {
          listing.availableQuantityKg = Math.max(0, listing.availableQuantityKg - exchange.quantityKg);
          if (listing.availableQuantityKg === 0) listing.status = 'reserved';
        }
        if ((status === 'cancelled' || status === 'rejected') && prevStatus === 'accepted') {
          listing.availableQuantityKg += exchange.quantityKg;
          if (listing.status === 'reserved') listing.status = 'available';
        }
        if (status === 'completed' && listing.availableQuantityKg === 0) {
          listing.status = 'completed';
        }
      }

      exchange.status = status;
      if (rejectionReason) exchange.rejectionReason = rejectionReason;
      if (status === 'completed' && (!exchange.impactMetrics || exchange.impactMetrics.biomassDivertedKg === 0)) {
        exchange.impactMetrics = {
          biomassDivertedKg: exchange.quantityKg,
          co2MitigatedKg: Number((exchange.quantityKg * 1.46).toFixed(2)),
        };
        if (!exchange.actualPickupDate) {
          exchange.actualPickupDate = new Date().toISOString();
        }
      }

      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: `Exchange status updated to ${status}`,
        data: enrichMemoryExchange(exchange),
      });
    }

    const exchange = await Exchange.findById(req.params.id);

    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found',
      });
    }

    const listing = await Listing.findById(exchange.listing);
    const isGenerator = exchange.generator.toString() === req.user._id.toString();
    const isUtilizer = exchange.utilizer.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    const prevStatus = exchange.status;

    // Validate permission based on target status
    if (status === 'accepted' || status === 'rejected') {
      if (!isGenerator && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Only the waste generator (farmer) can accept or reject this request',
        });
      }
    }

    if (status === 'cancelled') {
      if (!isUtilizer && !isGenerator && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to cancel this request',
        });
      }
    }

    if (status === 'completed') {
      if (!isGenerator && !isUtilizer && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to mark this exchange completed',
        });
      }
    }

    // Inventory adjustments on status transitions
    if (listing) {
      // When accepted: reserve inventory
      if (status === 'accepted' && prevStatus !== 'accepted') {
        listing.availableQuantityKg = Math.max(0, listing.availableQuantityKg - exchange.quantityKg);
        if (listing.availableQuantityKg === 0) {
          listing.status = 'reserved';
        }
        await listing.save();
      }

      // If accepted request is cancelled or rejected: release inventory back
      if (
        (status === 'cancelled' || status === 'rejected') &&
        prevStatus === 'accepted'
      ) {
        listing.availableQuantityKg += exchange.quantityKg;
        if (listing.status === 'reserved') {
          listing.status = 'available';
        }
        await listing.save();
      }

      // When completed: mark listing as completed if stock exhausted
      if (status === 'completed' && listing.availableQuantityKg === 0) {
        listing.status = 'completed';
        await listing.save();
      }
    }

    // Update exchange
    exchange.status = status;
    if (rejectionReason) exchange.rejectionReason = rejectionReason;

    await exchange.save(); // triggers pre('save') hook for CO2 and biomass calculation on 'completed'

    return res.status(200).json({
      success: true,
      message: `Exchange status updated to ${status}`,
      data: exchange,
    });
  } catch (error) {
    console.error('Update exchange status error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error updating exchange status',
    });
  }
};

/**
 * @desc    Get aggregated environmental impact metrics for the Impact Dashboard
 * @route   GET /api/exchanges/impact-summary
 * @access  Public
 */
export const getImpactSummary = async (req, res) => {
  try {
    const completedExchanges = isDBConnected()
      ? await Exchange.find({ status: 'completed' }).populate('listing', 'wasteType')
      : memoryStore.exchanges
          .filter(ex => ex.status === 'completed')
          .map(enrichMemoryExchange);

    let totalBiomassDivertedKg = 0;
    let totalCo2MitigatedKg = 0;
    let totalTransactions = completedExchanges.length;
    let totalFarmerRevenue = 0;
    const wasteTypeMap = {};

    completedExchanges.forEach((ex) => {
      const biomass = ex.impactMetrics?.biomassDivertedKg || ex.quantityKg || 0;
      const co2 = ex.impactMetrics?.co2MitigatedKg || Number((biomass * 1.46).toFixed(2));
      const amount = ex.totalAmount || 0;

      totalBiomassDivertedKg += biomass;
      totalCo2MitigatedKg += co2;
      totalFarmerRevenue += amount;

      const type = ex.listing?.wasteType || 'Other';
      wasteTypeMap[type] = (wasteTypeMap[type] || 0) + biomass;
    });

    return res.status(200).json({
      success: true,
      data: {
        totalBiomassDivertedKg: Number(totalBiomassDivertedKg.toFixed(2)),
        totalBiomassDivertedTons: Number((totalBiomassDivertedKg / 1000).toFixed(2)),
        totalCo2MitigatedKg: Number(totalCo2MitigatedKg.toFixed(2)),
        totalCo2MitigatedTons: Number((totalCo2MitigatedKg / 1000).toFixed(2)),
        totalExchangesCompleted: totalTransactions,
        totalFarmerRevenueRs: Number(totalFarmerRevenue.toFixed(2)),
        wasteTypeBreakdown: wasteTypeMap,
        isEstimate: true,
        calculationBasis: 'completed_exchanges_only',
        storageMode: isDBConnected() ? 'mongodb' : 'in_memory',
        methodologyNote:
          'Calculated from completed exchanges only using fixed conversion factors (default 1.46 kg CO2e/kg diverted). Indicative estimate, not a direct field measurement.',
      },
    });
  } catch (error) {
    console.error('Impact summary error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving environmental impact summary',
    });
  }
};

/**
 * Shared lookup + participant authorization helper for messaging, negotiation, and reviews.
 */
async function resolveAuthorizedExchange(req, res) {
  const userId = String(req.user._id);
  const isAdmin = req.user.role === 'admin';

  if (!isDBConnected()) {
    const ex = memoryStore.exchanges.find(e => String(e._id) === String(req.params.id));
    if (!ex) {
      res.status(404).json({ success: false, message: 'Exchange request not found' });
      return null;
    }
    const genId = String(ex.generator?._id || ex.generator);
    const utilId = String(ex.utilizer?._id || ex.utilizer);
    if (genId !== userId && utilId !== userId && !isAdmin) {
      res.status(403).json({ success: false, message: 'Not authorized to access this exchange' });
      return null;
    }
    return { exchange: ex, isMemory: true };
  }

  const exchange = await Exchange.findById(req.params.id);
  if (!exchange) {
    res.status(404).json({ success: false, message: 'Exchange request not found' });
    return null;
  }
  if (
    exchange.generator.toString() !== userId &&
    exchange.utilizer.toString() !== userId &&
    !isAdmin
  ) {
    res.status(403).json({ success: false, message: 'Not authorized to access this exchange' });
    return null;
  }
  return { exchange, isMemory: false };
}

/**
 * @desc    Send a chat message or price counter-offer on an exchange
 * @route   POST /api/exchanges/:id/messages
 * @access  Private (Participants or Admin)
 */
export const addExchangeMessage = async (req, res) => {
  try {
    const { text, proposedPricePerKg } = req.body;
    const cleanText = String(text || '').trim();
    const offerVal =
      proposedPricePerKg !== undefined && proposedPricePerKg !== '' && proposedPricePerKg !== null
        ? Number(proposedPricePerKg)
        : undefined;

    if (!cleanText && offerVal === undefined) {
      return res.status(400).json({ success: false, message: 'Please provide a message or proposed price' });
    }
    if (offerVal !== undefined && (!Number.isFinite(offerVal) || offerVal < 0)) {
      return res.status(400).json({ success: false, message: 'Proposed price must be 0 or greater' });
    }

    const found = await resolveAuthorizedExchange(req, res);
    if (!found) return;
    const { exchange, isMemory } = found;

    const msg = {
      senderId: String(req.user._id),
      senderName: req.user.name || 'User',
      senderRole: req.user.role || 'generator',
      text: cleanText || `Counter-offer: ₹${offerVal}/kg`,
      ...(offerVal !== undefined ? { proposedPricePerKg: offerVal } : {}),
      createdAt: new Date().toISOString(),
    };

    if (!Array.isArray(exchange.messages)) exchange.messages = [];
    exchange.messages.push(msg);
    if (offerVal !== undefined) {
      exchange.proposedPricePerKg = offerVal;
    }

    if (isMemory) {
      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: 'Message sent',
        data: enrichMemoryExchange(exchange),
      });
    }

    await exchange.save();
    return res.status(200).json({ success: true, message: 'Message sent', data: exchange });
  } catch (error) {
    console.error('Add exchange message error:', error);
    return res.status(500).json({ success: false, message: 'Server error sending message' });
  }
};

/**
 * @desc    Accept a proposed price or submit a counter-offer on an exchange
 * @route   PATCH /api/exchanges/:id/negotiate
 * @access  Private (Participants or Admin)
 */
export const respondToPriceOffer = async (req, res) => {
  try {
    const { action, proposedPricePerKg, message } = req.body;
    const found = await resolveAuthorizedExchange(req, res);
    if (!found) return;
    const { exchange, isMemory } = found;

    if (!Array.isArray(exchange.messages)) exchange.messages = [];

    if (action === 'accept') {
      const agreedPrice =
        proposedPricePerKg !== undefined && proposedPricePerKg !== ''
          ? Number(proposedPricePerKg)
          : (exchange.proposedPricePerKg ?? exchange.unitPrice);
      exchange.unitPrice = Number(agreedPrice);
      exchange.totalAmount = Number((exchange.quantityKg * exchange.unitPrice).toFixed(2));
      exchange.proposedPricePerKg = undefined;
      exchange.messages.push({
        senderId: String(req.user._id),
        senderName: req.user.name || 'User',
        senderRole: req.user.role,
        text: message || `Accepted agreed price: ₹${exchange.unitPrice}/kg (Total ₹${exchange.totalAmount}).`,
        proposedPricePerKg: exchange.unitPrice,
        createdAt: new Date().toISOString(),
      });
    } else {
      const counter = Number(proposedPricePerKg);
      if (!Number.isFinite(counter) || counter < 0) {
        return res.status(400).json({ success: false, message: 'Please provide a valid counter-offer price' });
      }
      exchange.proposedPricePerKg = counter;
      exchange.messages.push({
        senderId: String(req.user._id),
        senderName: req.user.name || 'User',
        senderRole: req.user.role,
        text: message || `Counter-offer submitted: ₹${counter}/kg`,
        proposedPricePerKg: counter,
        createdAt: new Date().toISOString(),
      });
    }

    if (isMemory) {
      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: action === 'accept' ? 'Price agreement updated' : 'Counter-offer sent',
        data: enrichMemoryExchange(exchange),
      });
    }

    await exchange.save();
    return res.status(200).json({
      success: true,
      message: action === 'accept' ? 'Price agreement updated' : 'Counter-offer sent',
      data: exchange,
    });
  } catch (error) {
    console.error('Negotiation error:', error);
    return res.status(500).json({ success: false, message: 'Server error processing negotiation' });
  }
};

/**
 * @desc    Submit rating & review for a completed exchange
 * @route   POST /api/exchanges/:id/review
 * @access  Private (Participants or Admin)
 */
export const submitExchangeReview = async (req, res) => {
  try {
    const score = Number(req.body?.score);
    const feedback = String(req.body?.feedback || '').trim();

    if (!Number.isFinite(score) || score < 1 || score > 5) {
      return res.status(400).json({ success: false, message: 'Rating score must be between 1 and 5' });
    }

    const found = await resolveAuthorizedExchange(req, res);
    if (!found) return;
    const { exchange, isMemory } = found;

    if (exchange.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Reviews can only be submitted after an exchange is completed',
      });
    }

    exchange.rating = {
      score: Math.round(score),
      feedback,
      ratedAt: new Date().toISOString(),
      ratedBy: req.user.name || 'User',
    };

    if (isMemory) {
      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: 'Review submitted successfully',
        data: enrichMemoryExchange(exchange),
      });
    }

    await exchange.save();
    return res.status(200).json({ success: true, message: 'Review submitted successfully', data: exchange });
  } catch (error) {
    console.error('Submit review error:', error);
    return res.status(500).json({ success: false, message: 'Server error submitting review' });
  }
};
