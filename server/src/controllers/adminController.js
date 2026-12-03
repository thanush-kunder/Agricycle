import { User, Listing, Exchange, WasteAnalysis } from '../models/index.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';

/**
 * @desc    Get platform-wide admin overview statistics
 * @route   GET /api/admin/overview
 * @access  Private (Admin only)
 */
export const getAdminOverview = async (req, res) => {
  try {
    if (isDBConnected()) {
      const [users, listings, exchanges, analyses] = await Promise.all([
        User.find().select('-password').lean(),
        Listing.find().lean(),
        Exchange.find().lean(),
        WasteAnalysis.find().lean(),
      ]);
      return res.status(200).json({
        success: true,
        data: {
          usersTotal: users.length,
          farmersCount: users.filter(u => u.role === 'generator').length,
          buyersCount: users.filter(u => u.role === 'utilizer').length,
          listingsTotal: listings.length,
          flaggedListings: listings.filter(l => l.isFlagged || l.status === 'flagged').length,
          exchangesTotal: exchanges.length,
          completedExchanges: exchanges.filter(e => e.status === 'completed').length,
          analysesTotal: analyses.length,
        },
      });
    }

    const users = memoryStore.users;
    const listings = memoryStore.listings;
    const exchanges = memoryStore.exchanges;
    const analyses = memoryStore.analyses;

    return res.status(200).json({
      success: true,
      data: {
        usersTotal: users.length,
        farmersCount: users.filter(u => u.role === 'generator').length,
        buyersCount: users.filter(u => u.role === 'utilizer').length,
        listingsTotal: listings.length,
        flaggedListings: listings.filter(l => l.isFlagged || l.status === 'flagged').length,
        exchangesTotal: exchanges.length,
        completedExchanges: exchanges.filter(e => e.status === 'completed').length,
        analysesTotal: analyses.length,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error retrieving admin overview' });
  }
};

/**
 * @desc    List all registered users (without passwords)
 * @route   GET /api/admin/users
 * @access  Private (Admin only)
 */
export const getAllUsersAdmin = async (req, res) => {
  try {
    if (isDBConnected()) {
      const users = await User.find().select('-password').sort({ createdAt: -1 }).lean();
      return res.status(200).json({ success: true, count: users.length, data: users });
    }

    const users = memoryStore.users.map(({ password, matchPassword, ...safe }) => safe);
    return res.status(200).json({ success: true, count: users.length, data: users });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error retrieving users' });
  }
};

/**
 * @desc    Verify or suspend a user account
 * @route   PATCH /api/admin/users/:id/status
 * @access  Private (Admin only)
 */
export const updateUserAdminStatus = async (req, res) => {
  try {
    const { isVerified, isSuspended } = req.body;

    if (isDBConnected()) {
      const user = await User.findById(req.params.id).select('-password');
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (isVerified !== undefined) user.isVerified = Boolean(isVerified);
      if (isSuspended !== undefined) user.isSuspended = Boolean(isSuspended);
      await user.save();
      return res.status(200).json({ success: true, message: 'User status updated', data: user });
    }

    const user = memoryStore.users.find(u => String(u._id) === String(req.params.id));
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (isVerified !== undefined) user.isVerified = Boolean(isVerified);
    if (isSuspended !== undefined) user.isSuspended = Boolean(isSuspended);
    persistMemoryStore();

    const { password, matchPassword, ...safe } = user;
    return res.status(200).json({ success: true, message: 'User status updated', data: safe });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error updating user status' });
  }
};

/**
 * @desc    List all marketplace listings for admin moderation
 * @route   GET /api/admin/listings
 * @access  Private (Admin only)
 */
export const getAllListingsAdmin = async (req, res) => {
  try {
    if (isDBConnected()) {
      const listings = await Listing.find().populate('generator', 'name email phone').sort({ createdAt: -1 }).lean();
      return res.status(200).json({ success: true, count: listings.length, data: listings });
    }
    return res.status(200).json({
      success: true,
      count: memoryStore.listings.length,
      data: memoryStore.listings,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error retrieving listings' });
  }
};

/**
 * @desc    Flag, unflag, or restore a listing
 * @route   PATCH /api/admin/listings/:id/flag
 * @access  Private (Admin only)
 */
export const flagListingAdmin = async (req, res) => {
  try {
    const { isFlagged, flagReason } = req.body;

    if (isDBConnected()) {
      const listing = await Listing.findById(req.params.id);
      if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
      listing.isFlagged = Boolean(isFlagged);
      listing.flagReason = flagReason || '';
      listing.status = listing.isFlagged ? 'flagged' : 'available';
      await listing.save();
      return res.status(200).json({ success: true, message: 'Listing moderation updated', data: listing });
    }

    const listing = memoryStore.listings.find(l => String(l._id) === String(req.params.id));
    if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
    listing.isFlagged = Boolean(isFlagged);
    listing.flagReason = flagReason || '';
    listing.status = listing.isFlagged ? 'flagged' : 'available';
    persistMemoryStore();
    return res.status(200).json({ success: true, message: 'Listing moderation updated', data: listing });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error moderating listing' });
  }
};

/**
 * @desc    List all exchanges for admin oversight
 * @route   GET /api/admin/exchanges
 * @access  Private (Admin only)
 */
export const getAllExchangesAdmin = async (req, res) => {
  try {
    if (isDBConnected()) {
      const exchanges = await Exchange.find()
        .populate('listing', 'title wasteType location')
        .populate('generator', 'name email')
        .populate('utilizer', 'name email')
        .sort({ createdAt: -1 })
        .lean();
      return res.status(200).json({ success: true, count: exchanges.length, data: exchanges });
    }

    const enriched = memoryStore.exchanges.map(ex => {
      const listing = memoryStore.listings.find(l => String(l._id) === String(ex.listing?._id || ex.listing));
      const gen = memoryStore.users.find(u => String(u._id) === String(ex.generator?._id || ex.generator));
      const util = memoryStore.users.find(u => String(u._id) === String(ex.utilizer?._id || ex.utilizer));
      return {
        ...ex,
        listing: listing ? { _id: listing._id, title: listing.title, wasteType: listing.wasteType } : ex.listing,
        generator: gen ? { _id: gen._id, name: gen.name, email: gen.email } : ex.generator,
        utilizer: util ? { _id: util._id, name: util.name, email: util.email } : ex.utilizer,
      };
    });
    return res.status(200).json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error retrieving exchanges' });
  }
};
