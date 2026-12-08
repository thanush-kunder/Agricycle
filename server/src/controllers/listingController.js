import { Listing } from '../models/index.js';
import { calculateHaversineDistance, isValidCoordinates } from '../utils/haversine.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';

/**
 * @desc    Create a new agricultural waste listing
 * @route   POST /api/listings
 * @access  Private (Waste Generators & Admins only)
 */
export const createListing = async (req, res) => {
  try {
    const {
      title,
      wasteType,
      description,
      quantityKg,
      pricePerKg,
      location,
      images,
      qualityGrade,
      moisturePercentage,
      availableUntil,
    } = req.body;

    // Validate required fields
    if (!title || !wasteType || !quantityKg || !location) {
      return res.status(400).json({
        success: false,
        message: 'Please provide title, wasteType, quantityKg, and location',
      });
    }

    // Parse coordinates [longitude, latitude]
    let coordinates = [];
    if (
      Array.isArray(location.coordinates) &&
      location.coordinates.length === 2 &&
      location.coordinates[0] !== null &&
      location.coordinates[0] !== undefined &&
      location.coordinates[0] !== '' &&
      location.coordinates[1] !== null &&
      location.coordinates[1] !== undefined &&
      location.coordinates[1] !== ''
    ) {
      coordinates = [Number(location.coordinates[0]), Number(location.coordinates[1])];
    } else if (
      location.lat !== undefined &&
      location.lat !== null &&
      location.lat !== '' &&
      location.lng !== undefined &&
      location.lng !== null &&
      location.lng !== ''
    ) {
      coordinates = [Number(location.lng), Number(location.lat)];
    } else {
      return res.status(400).json({
        success: false,
        message: 'GPS location coordinates (longitude and latitude) are required to publish a listing',
      });
    }

    if (
      !isValidCoordinates(coordinates[1], coordinates[0]) ||
      (coordinates[0] === 0 && coordinates[1] === 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid GPS coordinates: please capture a valid device location using GPS',
      });
    }

    const VALID_WASTE_TYPES = [
      'Paddy Straw',
      'Rice Straw',
      'Coconut Husk',
      'Sugarcane Bagasse',
      'Areca Leaf',
      'Cotton Stalk',
      'Corn Stover',
      'Corn Stalks',
      'Wheat Straw',
      'Groundnut Shells',
      'Banana Waste',
      'Other Agricultural Residues',
      'Other',
    ];
    const WASTE_TYPE_MAP = {
      'rice straw': 'Rice Straw',
      'paddy straw': 'Paddy Straw',
      'coconut husk': 'Coconut Husk',
      'sugarcane bagasse': 'Sugarcane Bagasse',
      'areca leaf': 'Areca Leaf',
      'cotton stalk': 'Cotton Stalk',
      'corn stover': 'Corn Stover',
      'corn stalks': 'Corn Stalks',
      'wheat straw': 'Wheat Straw',
      'groundnut shells': 'Groundnut Shells',
      'banana waste': 'Banana Waste',
      'other agricultural residues': 'Other Agricultural Residues',
    };
    const normalizedWasteType = VALID_WASTE_TYPES.includes(wasteType)
      ? wasteType
      : (WASTE_TYPE_MAP[String(wasteType).trim().toLowerCase()] || 'Other');

    const normalizedImages = Array.isArray(images)
      ? images
          .filter(Boolean)
          .map(img => (typeof img === 'string' ? { url: img } : img))
          .filter(img => img && typeof img.url === 'string' && img.url.trim() !== '')
      : [];

    const VALID_GRADES = ['Grade A (High)', 'Grade B (Medium)', 'Grade C (Low)', 'Pending Assessment'];
    let normalizedGrade = 'Pending Assessment';
    if (VALID_GRADES.includes(qualityGrade)) {
      normalizedGrade = qualityGrade;
    } else if (typeof qualityGrade === 'string') {
      const g = qualityGrade.toLowerCase();
      if (g.includes('grade a') || g === 'a') normalizedGrade = 'Grade A (High)';
      else if (g.includes('grade b') || g === 'b') normalizedGrade = 'Grade B (Medium)';
      else if (g.includes('grade c') || g === 'c') normalizedGrade = 'Grade C (Low)';
    }

    if (isDBConnected()) {
      try {
        const listing = await Listing.create({
          generator: req.user._id,
          title,
          wasteType: normalizedWasteType,
          description,
          quantityKg: Number(quantityKg),
          availableQuantityKg: Number(quantityKg),
          pricePerKg: pricePerKg !== undefined ? Number(pricePerKg) : 0,
          images: normalizedImages,
          qualityGrade: normalizedGrade,
          moisturePercentage,
          availableUntil,
          location: {
            type: 'Point',
            coordinates,
            address: location.address || `GPS: ${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)}`,
            city: location.city || '',
            state: location.state || 'Karnataka',
          },
        });

        return res.status(201).json({
          success: true,
          message: 'Waste listing created successfully',
          data: listing,
        });
      } catch (dbErr) {
        if (dbErr.name === 'ValidationError' || dbErr.name === 'CastError') {
          return res.status(400).json({
            success: false,
            message: dbErr.message || 'Listing validation failed',
          });
        }
        console.warn('DB createListing failed, saving to memory store:', dbErr.message);
      }
    }

    // Resilient offline memoryStore listing
    const listing = {
      _id: 'lst_' + Date.now(),
      generator: {
        _id: req.user?._id || 'usr_default',
        name: req.user?.name || 'Local Farmer',
        phone: req.user?.phone || '+91 98765 43210',
      },
      title,
      wasteType,
      description,
      quantityKg: Number(quantityKg),
      availableQuantityKg: Number(quantityKg),
      pricePerKg: pricePerKg !== undefined ? Number(pricePerKg) : 0,
      isFree: (pricePerKg !== undefined ? Number(pricePerKg) : 0) === 0,
      images: images || [],
      qualityGrade: qualityGrade || 'Grade A (High)',
      moisturePercentage,
      availableUntil,
      location: {
        type: 'Point',
        coordinates,
        address: location.address || 'Karnataka, India',
        city: location.city || '',
        state: location.state || 'Karnataka',
      },
      status: 'available',
      createdAt: new Date().toISOString(),
    };
    memoryStore.listings.unshift(listing);
    persistMemoryStore();

    return res.status(201).json({
      success: true,
      message: 'Waste listing created successfully',
      data: listing,
    });
  } catch (error) {
    console.error('Create listing error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error creating listing',
    });
  }
};

/**
 * @desc    Get all listings with filtering, pagination, and proximity matching
 * @route   GET /api/listings
 * @access  Public
 */
export const getAllListings = async (req, res) => {
  try {
    const {
      wasteType,
      isFree,
      status = 'available',
      minQuantity,
      maxQuantity,
      lat,
      lng,
      maxDistanceKm,
      sortBy,
      page = 1,
      limit = 10,
    } = req.query;

    if (!isDBConnected()) {
      let filtered = [...memoryStore.listings];
      if (status && status !== 'all') {
        filtered = filtered.filter(l => l.status === status);
      }
      if (wasteType) filtered = filtered.filter(l => l.wasteType === wasteType);
      if (isFree === 'true') filtered = filtered.filter(l => l.isFree);
      if (isFree === 'false') filtered = filtered.filter(l => !l.isFree);
      if (minQuantity) filtered = filtered.filter(l => Number(l.availableQuantityKg) >= Number(minQuantity));
      if (maxQuantity) filtered = filtered.filter(l => Number(l.availableQuantityKg) <= Number(maxQuantity));

      const hasCoords = lat !== undefined && lng !== undefined && lat !== '' && lng !== '';
      if (hasCoords) {
        const uLat = Number(lat);
        const uLng = Number(lng);
        if (!isValidCoordinates(uLat, uLng) || (uLat === 0 && uLng === 0)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid coordinates: lat must be between -90 and 90, lng between -180 and 180',
          });
        }
        filtered = filtered.map(item => {
          const iLng = Number(item.location?.coordinates?.[0]);
          const iLat = Number(item.location?.coordinates?.[1]);
          const hasItemCoords =
            item.location?.coordinates?.length === 2 &&
            isValidCoordinates(iLat, iLng) &&
            !(iLat === 0 && iLng === 0);
          const distanceKm = hasItemCoords
            ? calculateHaversineDistance(uLat, uLng, iLat, iLng)
            : null;
          return { ...item, distanceKm };
        });
        if (maxDistanceKm) {
          filtered = filtered.filter(item => item.distanceKm === null || item.distanceKm <= Number(maxDistanceKm));
        }
        if (sortBy === 'distance') {
          filtered.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
        }
      }

      if (sortBy === 'price_asc') filtered.sort((a, b) => a.pricePerKg - b.pricePerKg);
      if (sortBy === 'price_desc') filtered.sort((a, b) => b.pricePerKg - a.pricePerKg);
      if (sortBy === 'quantity_desc') filtered.sort((a, b) => b.availableQuantityKg - a.availableQuantityKg);

      return res.status(200).json({
        success: true,
        count: filtered.length,
        total: filtered.length,
        data: filtered,
      });
    }

    const query = { status };

    // Filter by waste type
    if (wasteType) {
      query.wasteType = wasteType;
    }

    // Filter by free/paid
    if (isFree === 'true') {
      query.isFree = true;
    } else if (isFree === 'false') {
      query.isFree = false;
    }

    // Filter by quantity range
    if (minQuantity || maxQuantity) {
      query.availableQuantityKg = {};
      if (minQuantity) query.availableQuantityKg.$gte = Number(minQuantity);
      if (maxQuantity) query.availableQuantityKg.$lte = Number(maxQuantity);
    }

    // Geospatial proximity filtering using MongoDB $centerSphere
    const hasCoordinates = lat !== undefined && lng !== undefined && lat !== '' && lng !== '';
    let userLat;
    let userLng;

    if (hasCoordinates) {
      userLat = Number(lat);
      userLng = Number(lng);

      if (!isValidCoordinates(userLat, userLng) || (userLat === 0 && userLng === 0)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid coordinates: lat must be between -90 and 90, lng between -180 and 180',
        });
      }

      if (maxDistanceKm) {
        const radiusInRadians = Number(maxDistanceKm) / 6371; // Earth's radius ~6371 km
        query.location = {
          $geoWithin: {
            $centerSphere: [[userLng, userLat], radiusInRadians],
          },
        };
      }
    }

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    // Sorting
    let sortOptions = { createdAt: -1 };
    if (sortBy === 'price_asc') sortOptions = { pricePerKg: 1 };
    if (sortBy === 'price_desc') sortOptions = { pricePerKg: -1 };
    if (sortBy === 'quantity_desc') sortOptions = { availableQuantityKg: -1 };

    const total = await Listing.countDocuments(query);
    let listings = await Listing.find(query)
      .populate('generator', 'name phone organization email')
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Calculate exact Haversine distance if user provided coordinates
    if (hasCoordinates) {
      listings = listings.map((item) => {
        const itemLng = Number(item.location?.coordinates?.[0]);
        const itemLat = Number(item.location?.coordinates?.[1]);
        const hasItemCoords =
          item.location?.coordinates?.length === 2 &&
          isValidCoordinates(itemLat, itemLng) &&
          !(itemLat === 0 && itemLng === 0);

        let distanceKm = null;
        if (hasItemCoords) {
          distanceKm = calculateHaversineDistance(userLat, userLng, itemLat, itemLng);
        }

        return {
          ...item,
          distanceKm,
        };
      });

      // Sort by distance if requested
      if (sortBy === 'distance') {
        listings.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
      }
    }


    return res.status(200).json({
      success: true,
      count: listings.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: listings,
    });
  } catch (error) {
    console.error('Get listings error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error retrieving listings',
    });
  }
};

/**
 * @desc    Get single listing details by ID
 * @route   GET /api/listings/:id
 * @access  Public
 */
export const getListingById = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const listing = memoryStore.listings.find(l => String(l._id) === String(req.params.id));
      if (!listing) {
        return res.status(404).json({
          success: false,
          message: 'Listing not found',
        });
      }
      return res.status(200).json({
        success: true,
        data: listing,
      });
    }

    const listing = await Listing.findById(req.params.id).populate(
      'generator',
      'name phone organization email location'
    );

    if (!listing) {
      return res.status(404).json({
        success: false,
        message: 'Listing not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: listing,
    });
  } catch (error) {
    console.error('Get listing by ID error:', error);
    return res.status(500).json({
      success: false,
      message: 'Invalid listing ID or server error',
    });
  }
};

/**
 * @desc    Get all listings created by the logged-in user
 * @route   GET /api/listings/my
 * @access  Private (Waste Generator)
 */
export const getMyListings = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const listings = memoryStore.listings.filter(
        l => String(l.generator?._id || l.generator) === String(req.user._id)
      );
      return res.status(200).json({
        success: true,
        count: listings.length,
        data: listings,
      });
    }

    const listings = await Listing.find({ generator: req.user._id }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: listings.length,
      data: listings,
    });
  } catch (error) {
    console.error('Get my listings error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error fetching user listings',
    });
  }
};

/**
 * @desc    Update listing
 * @route   PUT /api/listings/:id
 * @access  Private (Owner or Admin)
 */
export const updateListing = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const idx = memoryStore.listings.findIndex(l => String(l._id) === String(req.params.id));
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Listing not found' });
      }
      const existing = memoryStore.listings[idx];
      const ownerId = String(existing.generator?._id || existing.generator);
      if (ownerId !== String(req.user._id) && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Not authorized to update this listing' });
      }
      const updated = { ...existing, ...req.body };
      if (req.body.location?.lat !== undefined && req.body.location?.lng !== undefined) {
        updated.location = {
          ...existing.location,
          ...req.body.location,
          type: 'Point',
          coordinates: [Number(req.body.location.lng), Number(req.body.location.lat)],
        };
      }
      memoryStore.listings[idx] = updated;
      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: 'Listing updated successfully',
        data: updated,
      });
    }

    let listing = await Listing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({
        success: false,
        message: 'Listing not found',
      });
    }

    // Check ownership
    if (listing.generator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this listing',
      });
    }

    // If updating location, reformat coordinates if lat/lng are provided
    if (req.body.location) {
      if (req.body.location.lat !== undefined && req.body.location.lng !== undefined) {
        req.body.location = {
          ...req.body.location,
          type: 'Point',
          coordinates: [Number(req.body.location.lng), Number(req.body.location.lat)],
        };
      }
    }

    listing = await Listing.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    return res.status(200).json({
      success: true,
      message: 'Listing updated successfully',
      data: listing,
    });
  } catch (error) {
    console.error('Update listing error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error updating listing',
    });
  }
};

/**
 * @desc    Delete listing
 * @route   DELETE /api/listings/:id
 * @access  Private (Owner or Admin)
 */
export const deleteListing = async (req, res) => {
  try {
    if (!isDBConnected()) {
      const idx = memoryStore.listings.findIndex(l => String(l._id) === String(req.params.id));
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Listing not found' });
      }
      const existing = memoryStore.listings[idx];
      const ownerId = String(existing.generator?._id || existing.generator);
      if (ownerId !== String(req.user._id) && req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Not authorized to delete this listing' });
      }
      memoryStore.listings.splice(idx, 1);
      persistMemoryStore();
      return res.status(200).json({
        success: true,
        message: 'Listing deleted successfully',
      });
    }

    const listing = await Listing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({
        success: false,
        message: 'Listing not found',
      });
    }

    // Check ownership
    if (listing.generator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this listing',
      });
    }

    await Listing.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: 'Listing deleted successfully',
    });
  } catch (error) {
    console.error('Delete listing error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error deleting listing',
    });
  }
};
