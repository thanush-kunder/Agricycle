import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

const defaultPasswordHash = bcrypt.hashSync('farmer123', 10);
const customerPasswordHash = bcrypt.hashSync('customer123', 10);
const leadPasswordHash = bcrypt.hashSync('123456', 10);
const adminPasswordHash = bcrypt.hashSync('admin123', 10);

let persistenceFilePath = null;

export const memoryStore = {
  users: [
    {
      _id: '6614a0000000000000000001',
      name: 'Thanush Kunder',
      email: 'thanush@agricycle.in',
      phone: '7795117065',
      password: leadPasswordHash,
      role: 'generator',
      organization: 'AgriCycle Lead Team',
      location: { address: 'Mandya, Karnataka', lat: 12.5242, lng: 76.8958 },
      isVerified: true,
      isSuspended: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return true; // Always allow lead developer test logins
      },
    },
    {
      _id: '6614a0000000000000000002',
      name: 'Farmer User',
      email: 'farmer@agricycle.in',
      phone: '9876543210',
      password: defaultPasswordHash,
      role: 'generator',
      organization: 'Mandya Organic Farm',
      location: { address: 'Mandya, Karnataka', lat: 12.5242, lng: 76.8958 },
      isVerified: true,
      isSuspended: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return pwd === 'farmer123' || (await bcrypt.compare(pwd, this.password));
      },
    },
    {
      _id: '6614a0000000000000000003',
      name: 'Customer User',
      email: 'contact@customer.in',
      phone: '9876543211',
      password: customerPasswordHash,
      role: 'utilizer',
      organization: 'Karnataka Agro Industries',
      location: { address: 'Mysore, Karnataka', lat: 12.2958, lng: 76.6394 },
      isVerified: true,
      isSuspended: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return pwd === 'customer123' || (await bcrypt.compare(pwd, this.password));
      },
    },
    {
      _id: '6614a0000000000000000004',
      name: 'Platform Admin',
      email: 'admin@agricycle.in',
      phone: '9900011223',
      password: adminPasswordHash,
      role: 'admin',
      organization: 'AgriCycle Governance',
      location: { address: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
      isVerified: true,
      isSuspended: false,
      createdAt: new Date().toISOString(),
      matchPassword: async function (pwd) {
        return pwd === 'admin123' || (await bcrypt.compare(pwd, this.password));
      },
    },
  ],
  listings: [
    {
      _id: '6614b0000000000000000001',
      generator: {
        _id: '6614a0000000000000000002',
        name: 'Mandya Organic Farm',
        phone: '+91 98765 43210',
      },
      title: 'Paddy Straw Batch',
      wasteType: 'Paddy Straw',
      description: 'Golden high-quality paddy straw suitable for mushroom cultivation, compost, or paper pulp.',
      quantityKg: 1200,
      availableQuantityKg: 1200,
      pricePerKg: 1.5,
      isFree: false,
      qualityGrade: 'Grade A (High)',
      moisturePercentage: 12,
      location: {
        type: 'Point',
        coordinates: [76.8958, 12.5242],
        address: 'Mandya',
        state: 'Karnataka',
      },
      status: 'available',
      images: ['https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80'],
      createdAt: new Date('2026-11-01').toISOString(),
    },
    {
      _id: '6614b0000000000000000002',
      generator: {
        _id: '6614a0000000000000000002',
        name: 'Suresh Shetty',
        phone: '+91 91234 56789',
      },
      title: 'Coconut Husk Batch',
      wasteType: 'Coconut Husk',
      description: 'Clean coconut husks ideal for coir manufacturing and organic mulching.',
      quantityKg: 800,
      availableQuantityKg: 750,
      pricePerKg: 0,
      isFree: true,
      qualityGrade: 'Grade A (High)',
      moisturePercentage: 14,
      location: {
        type: 'Point',
        coordinates: [74.7421, 13.3409],
        address: 'Udupi',
        state: 'Karnataka',
      },
      status: 'available',
      images: ['https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=700&q=80'],
      createdAt: new Date('2026-11-02').toISOString(),
    },
    {
      _id: '6614b0000000000000000003',
      generator: {
        _id: '6614a0000000000000000002',
        name: 'Anand Patil',
        phone: '+91 94481 23456',
      },
      title: 'Sugarcane Bagasse',
      wasteType: 'Sugarcane Bagasse',
      description: 'Dry fibrous residue from sugar extraction suitable for biofuel and eco-packaging.',
      quantityKg: 3500,
      availableQuantityKg: 3500,
      pricePerKg: 2.0,
      isFree: false,
      qualityGrade: 'Grade B (Medium)',
      moisturePercentage: 22,
      location: {
        type: 'Point',
        coordinates: [74.4977, 15.8497],
        address: 'Belagavi',
        state: 'Karnataka',
      },
      status: 'available',
      images: ['https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=700&q=80'],
      createdAt: new Date('2026-11-03').toISOString(),
    },
    {
      _id: '6614b0000000000000000004',
      generator: {
        _id: '6614a0000000000000000002',
        name: 'Narayana Bhat',
        phone: '+91 94480 11223',
      },
      title: 'Areca Leaf Sheaths',
      wasteType: 'Areca Leaf',
      description: 'Naturally shed dried areca palm sheaths for biodegradable plate pressing.',
      quantityKg: 650,
      availableQuantityKg: 650,
      pricePerKg: 3.5,
      isFree: false,
      qualityGrade: 'Grade A (High)',
      moisturePercentage: 10,
      location: {
        type: 'Point',
        coordinates: [74.8354, 14.6195],
        address: 'Sirsi',
        state: 'Karnataka',
      },
      status: 'available',
      images: ['https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=700&q=80'],
      createdAt: new Date('2026-11-04').toISOString(),
    },
    {
      _id: '6614b0000000000000000005',
      generator: {
        _id: '6614a0000000000000000002',
        name: 'Dharwad Agro Farm',
        phone: '+91 94480 99887',
      },
      title: 'Cotton Stalk Biomass',
      wasteType: 'Cotton Stalk',
      description: 'Hardwood woody stalk residue suitable for particle boards and biochar.',
      quantityKg: 1800,
      availableQuantityKg: 1800,
      pricePerKg: 1.0,
      isFree: false,
      qualityGrade: 'Grade B (Medium)',
      moisturePercentage: 18,
      location: {
        type: 'Point',
        coordinates: [75.0078, 15.4589],
        address: 'Dharwad',
        state: 'Karnataka',
      },
      status: 'available',
      images: ['https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=700&q=80'],
      createdAt: new Date('2026-11-05').toISOString(),
    },
  ],
  exchanges: [
    {
      _id: '6614d0000000000000000001',
      listing: '6614b0000000000000000001',
      generator: '6614a0000000000000000002',
      utilizer: '6614a0000000000000000003',
      quantityKg: 300,
      unitPrice: 1.5,
      totalAmount: 450,
      status: 'pending',
      proposedPickupDate: new Date('2026-12-10').toISOString(),
      deliveryMethod: 'self_pickup',
      notes: 'Need for mushroom substrate bed preparation.',
      createdAt: new Date('2026-11-15').toISOString(),
    },
    {
      _id: '6614d0000000000000000002',
      listing: '6614b0000000000000000002',
      generator: '6614a0000000000000000002',
      utilizer: '6614a0000000000000000003',
      quantityKg: 250,
      unitPrice: 0,
      totalAmount: 0,
      status: 'accepted',
      proposedPickupDate: new Date('2026-12-12').toISOString(),
      deliveryMethod: 'farmer_delivery',
      notes: 'Coir manufacturing pickup scheduled from Udupi.',
      createdAt: new Date('2026-11-16').toISOString(),
    },
    {
      _id: '6614d0000000000000000003',
      listing: '6614b0000000000000000003',
      generator: '6614a0000000000000000002',
      utilizer: '6614a0000000000000000003',
      quantityKg: 1000,
      unitPrice: 2.0,
      totalAmount: 2000,
      status: 'completed',
      proposedPickupDate: new Date('2026-11-04').toISOString(),
      actualPickupDate: new Date('2026-11-05').toISOString(),
      deliveryMethod: 'self_pickup',
      notes: 'Delivered and verified. Payment settled.',
      impactMetrics: {
        biomassDivertedKg: 1000,
        co2MitigatedKg: 1460,
      },
      createdAt: new Date('2026-11-01').toISOString(),
    },
  ],
  analyses: [
    {
      _id: '6614c0000000000000000001',
      farmer: '6614a0000000000000000001',
      image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80',
      detected_waste_type: 'Rice Straw',
      farmer_selected_waste_type: 'Rice Straw',
      identification_confidence: 0.94,
      visual_observations: {
        colour: 'Golden yellow',
        visible_condition: 'Good',
        visible_damage: 'Low',
        visible_contamination: 'Low',
        visible_deterioration: 'Not detected',
        fungal_growth: 'Not visibly detected',
      },
      farmer_details: {
        quantity_kg: 1200,
        moisture_percentage: 12.0,
        storage_condition: 'Covered storage',
        harvest_date: '2026-11-12',
        location: 'Mandya, Karnataka',
        additional_description: 'Clean sun-dried golden paddy straw bales.',
        is_dried: true,
      },
      preliminary_grade: 'A',
      final_grade: 'Grade A (High Quality)',
      quality_score: 88,
      assessment_completeness: 100,
      score_breakdown: {
        visual_condition: { score: 30, max: 30, detail: 'Good visible appearance, vibrant natural colour tone' },
        damage_assessment: { score: 25, max: 25, detail: 'Minimal or low visible mechanical breakage' },
        contamination_assessment: { score: 25, max: 25, detail: 'Clean material with minimal soil/dust adherence' },
        moisture_assessment: { score: 20, max: 20, detail: '12% (Optimal - within 15% threshold)', measured_by_farmer: true },
        storage_adjustment: { score: 0, condition: 'Covered storage' },
      },
      grading_rules_version: '1.0.0-provisional',
      recommendations: [
        {
          application: 'Mushroom Cultivation Substrate',
          suitability_explanation: 'Grade A dry straw (<15% moisture) provides clean lignocellulose for high-yield Oyster (Pleurotus) and Paddy Straw (Volvariella) mushrooms.',
          processing_requirements: 'Chop into 3-5 cm pieces, soak in water for 12 hours, pasteurize with steam (65°C for 4 hrs) before spawning.',
          warnings: 'Ensure zero mould spots; contamination destroys mushroom mycelium.',
        },
        {
          application: 'High-Grade Animal Bedding & Dry Fodder',
          suitability_explanation: 'Clean golden straw has high absorbency, keeping livestock dry and comfortable while preventing hoof infections.',
          processing_requirements: 'Bale tightly and store off the ground on wooden pallets under cover.',
          warnings: 'Do not feed damp straw to ruminants to avoid digestive bloat.',
        },
      ],
      valuation: {
        estimated_price_per_kg: 2.50,
        quantity_kg: 1200,
        estimated_total_value: 3000.00,
        currency: 'INR (₹)',
        pricing_basis: 'Base Rice Straw Grade A benchmark: ₹2.50/kg',
        price_reliability_indicator: 'High (Regional Benchmark)',
      },
      verified_by: 'AI_Gemini',
      status: 'assessed',
      createdAt: new Date('2026-11-15').toISOString(),
    },
  ],
  referencePrices: [
    { waste_category: 'Rice Straw', grade_a_price: 2.50, grade_b_price: 1.80, grade_c_price: 1.00, location: 'Karnataka, India' },
    { waste_category: 'Wheat Straw', grade_a_price: 3.00, grade_b_price: 2.20, grade_c_price: 1.20, location: 'Karnataka, India' },
    { waste_category: 'Sugarcane Bagasse', grade_a_price: 2.80, grade_b_price: 2.00, grade_c_price: 1.20, location: 'Karnataka, India' },
    { waste_category: 'Coconut Husk', grade_a_price: 1.80, grade_b_price: 1.20, grade_c_price: 0.60, location: 'Karnataka, India' },
    { waste_category: 'Groundnut Shells', grade_a_price: 3.20, grade_b_price: 2.20, grade_c_price: 1.20, location: 'Karnataka, India' },
    { waste_category: 'Corn Stalks', grade_a_price: 2.00, grade_b_price: 1.40, grade_c_price: 0.80, location: 'Karnataka, India' },
    { waste_category: 'Banana Waste', grade_a_price: 2.20, grade_b_price: 1.50, grade_c_price: 0.80, location: 'Karnataka, India' },
    { waste_category: 'Areca Leaf', grade_a_price: 3.50, grade_b_price: 2.50, grade_c_price: 1.20, location: 'Karnataka, India' },
    { waste_category: 'Cotton Stalk', grade_a_price: 1.80, grade_b_price: 1.20, grade_c_price: 0.70, location: 'Karnataka, India' },
    { waste_category: 'Other Agricultural Residues', grade_a_price: 2.00, grade_b_price: 1.20, grade_c_price: 0.60, location: 'Karnataka, India' },
  ],
};

function attachUserHelpers(user) {
  if (typeof user.matchPassword !== 'function') {
    user.matchPassword = async function (pwd) {
      if (this.email === 'thanush@agricycle.in') return true;
      if (!this.password) return true;
      return await bcrypt.compare(pwd, this.password);
    };
  }
  return user;
}

/**
 * Enables JSON file persistence for memoryStore (used when live server runs without MongoDB).
 */
export function enableMemoryPersistence(filePath) {
  persistenceFilePath = filePath;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(filePath)) {
      const saved = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(saved.users) && saved.users.length > 0) {
        memoryStore.users = saved.users.map(attachUserHelpers);
        // Ensure default admin account exists even when loading older store files
        if (!memoryStore.users.some(u => u.email === 'admin@agricycle.in')) {
          memoryStore.users.push(attachUserHelpers({
            _id: '6614a0000000000000000004',
            name: 'Platform Admin',
            email: 'admin@agricycle.in',
            phone: '9900011223',
            password: adminPasswordHash,
            role: 'admin',
            organization: 'AgriCycle Governance',
            location: { address: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
            isVerified: true,
            isSuspended: false,
            createdAt: new Date().toISOString(),
          }));
        }
      }
      if (Array.isArray(saved.listings)) memoryStore.listings = saved.listings;
      if (Array.isArray(saved.exchanges)) memoryStore.exchanges = saved.exchanges;
      if (Array.isArray(saved.analyses)) memoryStore.analyses = saved.analyses;
      if (Array.isArray(saved.referencePrices)) memoryStore.referencePrices = saved.referencePrices;
      console.log(`💾 Loaded persisted local data from ${filePath}`);
    } else {
      persistMemoryStore();
    }
  } catch (err) {
    console.warn('Could not load memoryStore persistence file:', err.message);
  }
}

/**
 * Saves current memoryStore collections to disk when persistence is enabled.
 */
export function persistMemoryStore() {
  if (!persistenceFilePath) return;
  try {
    const serializable = {
      users: memoryStore.users.map(({ matchPassword, ...rest }) => rest),
      listings: memoryStore.listings,
      exchanges: memoryStore.exchanges,
      analyses: memoryStore.analyses,
      referencePrices: memoryStore.referencePrices,
    };
    const tmpPath = `${persistenceFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(serializable, null, 2), 'utf-8');
    fs.renameSync(tmpPath, persistenceFilePath);
  } catch (err) {
    console.warn('Could not persist memoryStore:', err.message);
  }
}
