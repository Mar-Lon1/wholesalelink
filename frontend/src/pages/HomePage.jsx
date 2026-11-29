import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Sprout,
  Handshake,
  Truck,
  CheckCircle2,
  Package,
  Store,
  ShoppingBag,
  Shield,
  Apple,
  Drumstick,
  Beef,
  Egg,
  Flame,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { productsAPI } from '../services/api';
import ProductCard from '../components/ProductCard';
import ErrorMessage from '../components/ErrorMessage';
import heroFarmerImg from '../assets/hero-farmer.jpg';

const TRUST_PILLARS = [
  {
    icon: Sprout,
    title: 'Fresh Produce',
    subtitle: 'Direct from Farmers',
  },
  {
    icon: Handshake,
    title: 'Trusted Suppliers',
    subtitle: 'Across Ghana',
  },
  {
    icon: Truck,
    title: 'Competitive Prices',
    subtitle: 'For Your Business',
  },
];

const FARM_CATEGORIES = [
  { name: 'Fresh Vegetables & Peppers', desc: 'Navrongo tomatoes, kpakpo shito, garden eggs & okra', icon: Store },
  { name: 'Tubers & Roots', desc: 'Techiman pona yam, cassava for fufu & sweet potatoes', icon: Package },
  { name: 'Plantains & Bananas', desc: 'Green apem for fufu/ampesi & ripe apantu', icon: ShoppingBag },
  { name: 'Leafy Greens & Fresh Herbs', desc: 'Fresh kontomire, gboma & spring onions', icon: Shield },
  { name: 'Fresh Fruits & Citrus', desc: 'Sugarloaf pineapples, sweet oranges & melons', icon: Apple },
  { name: 'Poultry & Farm-Dressed Birds', desc: 'Fresh dressed broiler chicken & guinea fowls', icon: Drumstick },
  { name: 'Butchery & Fresh Meat', desc: 'Tender goat meat, beef soup cuts & pork', icon: Beef },
  { name: 'Eggs & Fresh Farm Dairy', desc: 'Crates of brown farm eggs & fresh cow milk', icon: Egg },
  { name: 'Cooking Oils & Essentials', desc: 'Artisanal zomi palm oil, palm nuts & groundnuts', icon: Flame },
  { name: 'Local Grains & Legumes', desc: 'Ghana rice, white cowpeas & dried yellow maize', icon: Package },
];

export default function HomePage({ onAddToCart }) {
  const { user } = useAuth();
  const [popularProducts, setPopularProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [cartError, setCartError] = useState('');

  const canOrder = user?.role === 'RETAILER' && user?.approvalStatus === 'APPROVED';
  const dashboardPath = user?.role === 'ADMIN' ? '/admin' : '/dashboard';

  useEffect(() => {
    productsAPI
      .list({ limit: 5, sortBy: 'createdAt', sortOrder: 'desc' })
      .then((res) => setPopularProducts(res.data.data.products || []))
      .catch(() => setPopularProducts([]))
      .finally(() => setProductsLoading(false));
  }, []);

  function handleAddToCart(product) {
    setCartError('');
    try {
      onAddToCart(product, product.minimumOrderQuantity);
    } catch (err) {
      setCartError(err.message);
    }
  }

  return (
    <div className="flex flex-col gap-12 pb-16">
      {/* Hero Section */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7">
        <div className="relative rounded-3xl overflow-hidden shadow-elevated bg-brand-forest min-h-[420px] sm:min-h-[470px] flex items-center">
          {/* Background Hero Photograph */}
          <img
            src={heroFarmerImg}
            alt="Ghanaian farmer holding a crate of freshly harvested tomatoes"
            className="absolute inset-0 w-full h-full object-cover object-[70%_center] sm:object-center"
            loading="eager"
          />

          {/* Directional forest-green overlay for crystal-clear headline contrast */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c2d1e]/95 via-[#0f3825]/80 to-[#0f3825]/20 sm:to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b271a]/80 via-transparent to-transparent sm:hidden" />

          {/* Hero Copy */}
          <div className="relative z-10 max-w-xl px-6 sm:px-10 lg:px-14 py-12 sm:py-16 flex flex-col items-start gap-5">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-white">
              Connect Directly.
              <span className="block text-[#63df84] mt-1">Trade Better.</span>
            </h1>

            <p className="text-sm sm:text-base text-emerald-50/90 max-w-md leading-relaxed">
              A B2B agricultural marketplace connecting Ghanaian farmers with food vendors, restaurants, caterers, and bulk buyers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 w-full sm:w-auto">
              <Link
                to="/products"
                className="btn bg-brand hover:bg-brand-light text-white rounded-full px-6 py-3 text-sm font-bold shadow-lg"
              >
                Browse Products <ArrowRight className="w-4 h-4" />
              </Link>
              {user ? (
                <Link
                  to={dashboardPath}
                  className="btn bg-white/10 hover:bg-white/20 text-white border border-white/40 backdrop-blur-sm rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Go to Dashboard
                </Link>
              ) : (
                <Link
                  to="/register"
                  className="btn bg-white/10 hover:bg-white/20 text-white border border-white/40 backdrop-blur-sm rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Join Now
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Trust / Value Proposition Strip */}
        <div className="mt-5 bg-cream rounded-2xl border border-cream-border px-5 py-5 sm:px-8 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 sm:divide-x sm:divide-cream-border">
          {TRUST_PILLARS.map(({ icon: Icon, title, subtitle }) => (
            <div key={title} className="flex items-center gap-3.5 sm:pl-6 first:sm:pl-0">
              <div className="w-11 h-11 rounded-2xl bg-white text-brand flex items-center justify-center shadow-soft shrink-0 border border-cream-border">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-bold text-slate-900 text-sm sm:text-base leading-tight">{title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Popular Products Live Preview */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Popular Products</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Live wholesale produce listings from approved farmers across Ghana
            </p>
          </div>
          <Link
            to="/products"
            className="text-sm font-bold text-brand hover:text-brand-dark inline-flex items-center gap-1 shrink-0"
          >
            View All <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {cartError && (
          <div className="mb-4">
            <ErrorMessage message={cartError} />
          </div>
        )}

        {productsLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="card overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="p-4 flex flex-col gap-2">
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : popularProducts.length === 0 ? (
          <div className="card p-8 text-center text-slate-500 text-sm">
            No active harvest listings yet.{' '}
            <Link to="/register" className="text-brand font-semibold hover:underline">
              Join as a farmer to list your first harvest.
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {popularProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                compact
                onAddToCart={canOrder ? handleAddToCart : undefined}
              />
            ))}
          </div>
        )}
      </section>

      {/* For Farmers & For Businesses Value Cards */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div
          id="for-farmers"
          className="card p-6 sm:p-8 bg-brand-forest text-white border-emerald-900 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col gap-3">
            <span className="self-start px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-[#63df84]">
              For Farmers & Cooperatives
            </span>
            <h2 className="text-2xl font-extrabold leading-tight">
              Sell Harvests Directly to Verified Commercial Kitchens
            </h2>
            <p className="text-sm text-emerald-100/80 leading-relaxed">
              Publish daily crate, sack, and tuber stock at transparent wholesale prices and receive structured orders from chop bars, restaurants, and caterers.
            </p>
            <ul className="flex flex-col gap-2 text-xs sm:text-sm text-emerald-50/90 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#63df84] shrink-0" />
                Manage harvest listings, pricing & MOQs from one dashboard
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#63df84] shrink-0" />
                Track incoming vendor orders from confirmation to completion
              </li>
            </ul>
          </div>
          <div>
            <Link
              to={user ? dashboardPath : '/register'}
              className="btn bg-white text-brand-forest hover:bg-cream rounded-full px-5 py-2.5 text-sm font-bold"
            >
              {user ? 'Open Farm Dashboard' : 'Register as a Farmer'} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div
          id="for-businesses"
          className="card p-6 sm:p-8 bg-white flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col gap-3">
            <span className="self-start px-3 py-1 rounded-full text-xs font-bold bg-primary-50 text-brand">
              For Food Vendors & Bulk Buyers
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
              Skip 4:00 AM Market Runs with Reliable Farm Supply
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Compare farm-gate prices across Techiman, Ada, Suhum, and Agbogbloshie hubs, place wholesale kitchen orders, and reorder daily staples in one click.
            </p>
            <ul className="flex flex-col gap-2 text-xs sm:text-sm text-slate-700 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
                Verified farmers approved by WholesaleLink administrators
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
                Early-morning kitchen delivery or market depot pickup
              </li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/suppliers"
              className="btn-primary rounded-full px-5 py-2.5 text-sm font-bold"
            >
              Explore Approved Farmers <ArrowRight className="w-4 h-4" />
            </Link>
            {!user && (
              <Link to="/register" className="btn-secondary rounded-full px-5 py-2.5 text-sm">
                Create Vendor Account
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* About / How It Works */}
      <section id="about" className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-cream rounded-3xl border border-cream-border p-6 sm:p-10">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-2xl font-extrabold text-slate-900">How WholesaleLink Works</h2>
            <p className="text-slate-600 text-sm mt-1">
              Structured B2B agricultural trade built for Ghanaian food kitchens and local producers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: '1',
                title: 'Sign Up & Get Verified',
                desc: 'Farmers and food vendors submit business details for quick administrator review to maintain marketplace trust.',
              },
              {
                step: '2',
                title: 'Compare & Order in Bulk',
                desc: 'Browse crates of tomatoes, 100-tuber yam batches, plantain bunches, and 50kg sacks with transparent MOQs.',
              },
              {
                step: '3',
                title: 'Track Delivery & Reorder',
                desc: 'Follow order status from Pending to Ready and repeat recurring kitchen orders in a single tap.',
              },
            ].map((item) => (
              <div key={item.step} className="bg-white rounded-2xl p-5 border border-cream-border flex flex-col gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-brand-forest text-white font-extrabold text-sm flex items-center justify-center">
                  {item.step}
                </span>
                <h3 className="font-bold text-slate-900 text-base">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Browse by Farm Produce Category */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Browse by Category</h2>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              Jump directly to fresh farm crops, grains, fruits, and protein
            </p>
          </div>
          <Link to="/products" className="text-sm font-bold text-brand hover:underline inline-flex items-center gap-1">
            All categories <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FARM_CATEGORIES.map(({ name, desc, icon: Icon }) => (
            <Link
              key={name}
              to={`/products?category=${encodeURIComponent(name)}`}
              className="card p-4 sm:p-5 hover:shadow-card hover:border-brand/40 transition-all flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl bg-primary-50 text-brand flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">{name}</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
