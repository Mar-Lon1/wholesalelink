import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Sprout,
  ClipboardList,
  Wallet,
  Clock,
  Plus,
  ArrowRight,
  ShoppingCart,
  CheckCircle2,
  Package,
  Store,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ordersAPI, productsAPI } from '../services/api';
import ApprovalBanner from '../components/ApprovalBanner';
import StatCard from '../components/StatCard';
import AreaChartCard from '../components/AreaChartCard';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import ProductCard from '../components/ProductCard';
import { PageLoader } from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';
import { getProductImage } from '../utils/produceImages';
import vendorPromoImg from '../assets/vendor-promo.jpg';

function formatMoney(amount) {
  return `GH₵ ${Number(amount || 0).toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildSalesSeries(orders, rangeDays) {
  const cutoff = rangeDays ? Date.now() - rangeDays * 24 * 60 * 60 * 1000 : 0;
  const valid = (orders || []).filter(
    (o) => o.status !== 'CANCELLED' && (!cutoff || new Date(o.createdAt).getTime() >= cutoff)
  );
  if (valid.length === 0) return [];

  const byDay = new Map();
  for (const o of valid) {
    const d = new Date(o.createdAt);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const prev = byDay.get(key) || { key, label, sales: 0 };
    prev.sales += Number(o.subtotal || 0);
    byDay.set(key, prev);
  }

  return Array.from(byDay.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-10)
    .map(({ label, sales }) => ({ label, sales: Number(sales.toFixed(2)) }));
}

export default function DashboardPage() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') return <Navigate to="/admin" replace />;
  return user?.role === 'WHOLESALER' ? <WholesalerDashboard /> : <RetailerDashboard />;
}

function RetailerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      ordersAPI.list({ limit: 50 }),
      productsAPI.list({ limit: 4, sortBy: 'createdAt', sortOrder: 'desc' }),
    ])
      .then(([ordRes, prodRes]) => {
        setOrders(ordRes.data.data.orders || []);
        setTotalOrders(ordRes.data.data.pagination?.total ?? ordRes.data.data.orders?.length ?? 0);
        setFeaturedProducts(prodRes.data.data.products || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((o) => ['PENDING', 'CONFIRMED', 'PROCESSING', 'READY'].includes(o.status)).length,
    [orders]
  );
  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'COMPLETED').length,
    [orders]
  );
  const totalSpent = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((sum, o) => sum + Number(o.subtotal || 0), 0),
    [orders]
  );

  const greetingName = user?.profile?.contactName || user?.profile?.businessName || 'Food Vendor';

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      {/* Greeting */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Welcome back, {greetingName}
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Find the freshest farm produce for {user?.profile?.businessName || 'your business'}.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <StatCard
          label="Total Orders"
          value={totalOrders}
          icon={ShoppingCart}
          iconClassName="bg-primary-50 text-brand"
        />
        <StatCard
          label="Active Orders"
          value={activeOrders}
          icon={Clock}
          iconClassName="bg-amber-50 text-amber-600"
          valueClassName="text-amber-700"
        />
        <StatCard
          label="Completed Orders"
          value={completedOrders}
          icon={CheckCircle2}
          iconClassName="bg-emerald-50 text-emerald-700"
        />
        <StatCard
          label="Total Spent"
          value={formatMoney(totalSpent)}
          icon={Wallet}
          iconClassName="bg-primary-50 text-brand-forest"
          valueClassName="text-brand-forest"
        />
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Main Split: Agricultural Promo Banner + Your Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Promo Banner matching reference mockup */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden bg-brand-forest text-white shadow-card min-h-[260px] flex items-center">
          <img
            src={vendorPromoImg}
            alt="Fresh Ghanaian farm produce basket"
            className="absolute inset-0 w-full h-full object-cover object-right"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0e3423]/95 via-[#103b27]/85 to-[#103b27]/20" />
          <div className="relative z-10 p-6 sm:p-8 max-w-sm flex flex-col items-start gap-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              Fresh Produce.
              <span className="block text-[#63df84]">Better Prices.</span>
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              Source directly from trusted, admin-approved farmers and cooperatives across Ghana.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 mt-1">
              <Link
                to="/products"
                id="browse-products-cta"
                className="btn bg-white text-brand-forest hover:bg-cream rounded-full px-5 py-2.5 text-xs sm:text-sm font-bold shadow-md"
              >
                Browse Marketplace <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/requests/new"
                className="btn bg-white/15 hover:bg-white/25 text-white border border-white/30 rounded-full px-4 py-2.5 text-xs sm:text-sm font-semibold"
              >
                Request Produce
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Your Orders */}
        <div className="lg:col-span-6 card p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Your Orders</h2>
            <Link to="/orders" className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <PageLoader />
          ) : orders.length === 0 ? (
            <div className="my-auto py-8 text-center flex flex-col items-center gap-2 text-slate-400">
              <ClipboardList className="w-9 h-9 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">No produce orders placed yet.</p>
              <Link to="/products" className="btn-primary btn-sm mt-1">
                Start Sourcing Harvests
              </Link>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-surface-border">
              {orders.slice(0, 4).map((order) => {
                const firstItem = order.items?.[0];
                const totalQty = order.items?.reduce((s, i) => s + i.quantity, 0) ?? 0;
                return (
                  <Link
                    key={order.id}
                    to={`/orders/${order.id}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-surface-muted/60 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getProductImage(firstItem)}
                        alt={firstItem?.productName || order.reference}
                        className="w-11 h-11 rounded-xl object-cover shrink-0 border border-surface-border"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {firstItem?.productName || order.reference}
                          {order.items?.length > 1 ? ` +${order.items.length - 1} more` : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          {totalQty} unit{totalQty !== 1 ? 's' : ''} · {formatMoney(order.subtotal)}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={order.status} />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Live Marketplace Preview */}
      {featuredProducts.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Fresh Harvests Available Now</h2>
              <p className="text-xs text-slate-500">Latest listings from approved Ghanaian farmers</p>
            </div>
            <Link to="/products" className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1">
              Explore all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function WholesalerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [chartRange, setChartRange] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      ordersAPI.list({ limit: 50 }),
      productsAPI.myListings({ limit: 50 }),
    ])
      .then(([ordRes, prodRes]) => {
        setOrders(ordRes.data.data.orders || []);
        setTotalOrders(ordRes.data.data.pagination?.total ?? ordRes.data.data.orders?.length ?? 0);
        setProducts(prodRes.data.data.products || []);
        setTotalProducts(prodRes.data.data.pagination?.total ?? prodRes.data.data.products?.length ?? 0);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const isApproved = user?.approvalStatus === 'APPROVED';
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'PENDING').length,
    [orders]
  );
  const totalSales = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((sum, o) => sum + Number(o.subtotal || 0), 0),
    [orders]
  );
  const salesChartData = useMemo(() => buildSalesSeries(orders, chartRange), [orders, chartRange]);

  const greetingName = user?.profile?.contactName || user?.profile?.businessName || 'Farmer';

  return (
    <div className="flex flex-col gap-6">
      <ApprovalBanner />

      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Welcome back, {greetingName}
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Grow {user?.profile?.businessName || 'your farm business'} with Farm2Vendor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link to="/buyer-requests" className="btn-secondary btn-sm">
            Buyer Requests
          </Link>
          {isApproved ? (
            <Link to="/my-products/new" id="add-product-cta" className="btn-primary">
              <Plus className="w-4 h-4" /> Add Product
            </Link>
          ) : (
            <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
              Posting unlocks after admin approval
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <StatCard
          label="Products"
          value={totalProducts}
          icon={Sprout}
          iconClassName="bg-primary-50 text-brand"
        />
        <StatCard
          label="Total Orders"
          value={totalOrders}
          icon={ClipboardList}
          iconClassName="bg-blue-50 text-blue-700"
        />
        <StatCard
          label="Total Sales"
          value={formatMoney(totalSales)}
          icon={Wallet}
          iconClassName="bg-emerald-50 text-brand-forest"
          valueClassName="text-brand-forest"
        />
        <StatCard
          label="Pending Orders"
          value={pendingOrdersCount}
          icon={Clock}
          iconClassName="bg-amber-50 text-amber-600"
          valueClassName={pendingOrdersCount > 0 ? 'text-amber-600' : 'text-slate-900'}
        />
      </div>

      {error && <ErrorMessage message={error} />}

      {loading ? (
        <PageLoader />
      ) : (
        <>
          {/* Middle Row: Sales Overview Chart + Recent Orders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <AreaChartCard
                title="Sales Overview"
                subtitle="Revenue from non-cancelled vendor orders"
                data={salesChartData}
                series={[{ key: 'sales', label: 'Sales', color: '#167943' }]}
                formatValue={(v) => `GH₵ ${Number(v).toLocaleString('en-GH')}`}
                emptyMessage="No sales recorded in this period yet."
                rightSlot={
                  <select
                    aria-label="Sales overview date range"
                    value={chartRange}
                    onChange={(e) => setChartRange(Number(e.target.value))}
                    className="text-base sm:text-xs font-semibold bg-surface-muted border border-surface-border rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand/30"
                  >
                    <option value={30}>Last 30 days</option>
                    <option value={0}>All time</option>
                  </select>
                }
              />
            </div>

            <div className="lg:col-span-5 card p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
                <Link to="/orders" className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1">
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {orders.length === 0 ? (
                <div className="my-auto py-8 text-center flex flex-col items-center gap-2 text-slate-400">
                  <Store className="w-9 h-9 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">No vendor orders yet.</p>
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-surface-border">
                  {orders.slice(0, 4).map((o) => {
                    const buyerName = o.retailer?.profile?.businessName || 'Food Vendor';
                    const totalQty = o.items?.reduce((s, i) => s + i.quantity, 0) ?? 0;
                    const initials = buyerName.slice(0, 2).toUpperCase();
                    return (
                      <Link
                        key={o.id}
                        to={`/orders/${o.id}`}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-surface-muted/60 -mx-2 px-2 rounded-xl transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-full bg-cream text-brand-forest font-bold text-xs flex items-center justify-center shrink-0 border border-cream-border">
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{buyerName}</p>
                            <p className="text-xs text-slate-500">
                              {totalQty} unit{totalQty !== 1 ? 's' : ''} · {formatMoney(o.subtotal)}
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={o.status} />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Strip: Your Products */}
          <div className="card p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Your Products</h2>
                <p className="text-xs text-slate-500">Click any harvest listing to edit price or stock</p>
              </div>
              <div className="flex items-center gap-2">
                <Link to="/my-products" className="btn-secondary btn-sm">
                  Manage All
                </Link>
                {isApproved && (
                  <Link to="/my-products/new" className="btn-primary btn-sm">
                    <Plus className="w-3.5 h-3.5" /> Add Product
                  </Link>
                )}
              </div>
            </div>

            {products.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No harvest listings yet"
                description="Publish your first farm produce listing so Ghanaian food vendors can discover and order from you."
                actionLabel={isApproved ? 'Post Your First Harvest' : undefined}
                actionTo={isApproved ? '/my-products/new' : undefined}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {products.slice(0, 5).map((p) => (
                  <Link
                    key={p.id}
                    to={`/my-products/${p.id}/edit`}
                    className="group rounded-2xl border border-surface-border overflow-hidden hover:border-brand/40 hover:shadow-card transition-all flex flex-col bg-white"
                  >
                    <div className="relative aspect-[4/3] bg-cream overflow-hidden">
                      <img
                        src={getProductImage(p)}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.active ? 'bg-brand text-white' : 'bg-slate-800/80 text-white'
                        }`}
                      >
                        {p.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="p-3 flex flex-col gap-0.5">
                      <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs font-extrabold text-brand">
                        GH₵ {Number(p.price).toFixed(2)}
                        <span className="text-[10px] text-slate-400 font-normal"> / {p.unit}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {p.availableQuantity} in stock
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
