import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCart, Menu, X, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from './BrandLogo';

const PUBLIC_NAV = [
  { to: '/', label: 'Home', exact: true },
  { to: '/products', label: 'Marketplace' },
  { to: '/suppliers', label: 'Suppliers' },
  { to: '/#for-farmers', label: 'For Farmers' },
  { to: '/#for-businesses', label: 'For Businesses' },
  { to: '/#about', label: 'About' },
];

export default function PublicLayout({ children, cart, onCartOpen }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardPath = user?.role === 'ADMIN' ? '/admin' : '/dashboard';

  function isActive(item) {
    if (item.to.startsWith('/#')) return false;
    if (item.exact) return location.pathname === '/';
    return location.pathname.startsWith(item.to);
  }

  async function handleLogout() {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  }

  return (
    <div className="min-h-dvh flex flex-col bg-cream-soft text-slate-800">
      {/* Top White SaaS Header */}
      <header className="bg-white/95 backdrop-blur border-b border-cream-border sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link to="/" className="shrink-0">
            <BrandLogo variant="light" />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {PUBLIC_NAV.map((item) => {
              const active = isActive(item);
              const classes = `px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                active
                  ? 'text-brand bg-primary-50'
                  : 'text-slate-600 hover:text-brand-forest hover:bg-surface-muted'
              }`;

              if (item.to.startsWith('/#')) {
                return (
                  <a key={item.to} href={item.to} className={classes}>
                    {item.label}
                  </a>
                );
              }
              return (
                <Link key={item.to} to={item.to} className={classes}>
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Auth & Cart Actions */}
          <div className="flex items-center gap-2">
            {user?.role === 'RETAILER' && user?.approvalStatus === 'APPROVED' && (
              <button
                id="cart-btn"
                type="button"
                onClick={onCartOpen}
                aria-label="Open cart"
                className="relative p-2 rounded-xl text-slate-600 hover:text-brand hover:bg-primary-50 transition-colors"
              >
                <ShoppingCart className="w-5 h-5" />
                {cart?.itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-brand text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {cart.itemCount}
                  </span>
                )}
              </button>
            )}

            {user ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to={dashboardPath}
                  className="btn bg-brand-forest hover:bg-brand text-white rounded-full px-4 py-2 text-xs font-semibold"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  {user.role === 'ADMIN' ? 'Admin Console' : 'Dashboard'}
                </Link>
                <button
                  id="logout-btn"
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-full text-sm font-semibold text-slate-700 hover:bg-surface-muted transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-5 py-2 rounded-full text-sm font-semibold bg-brand-forest text-white hover:bg-brand transition-colors shadow-sm"
                >
                  Sign Up
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              id="mobile-menu-btn"
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
              className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-surface-muted"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden bg-white border-t border-surface-border px-4 py-4 flex flex-col gap-1 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
            {PUBLIC_NAV.map((item) => {
              const classes =
                'px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:bg-primary-50 hover:text-brand';
              if (item.to.startsWith('/#')) {
                return (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={classes}
                  >
                    {item.label}
                  </a>
                );
              }
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={classes}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-3 mt-2 border-t border-surface-border flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary w-full"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    {user.role === 'ADMIN' ? 'Open Admin Console' : 'Go to Dashboard'}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary w-full"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="btn-secondary w-full text-center"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="btn bg-brand-forest text-white hover:bg-brand w-full text-center"
                  >
                    Sign Up
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-brand-forest text-emerald-100/80 py-10 px-4 sm:px-6 lg:px-8 border-t border-emerald-900">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2">
            <BrandLogo variant="dark" />
            <p className="text-xs text-emerald-100/65 max-w-md">
              Connecting Ghanaian farmers and agricultural cooperatives directly with chop bars, restaurants, caterers, and bulk food buyers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
            <Link to="/products" className="hover:text-white transition-colors">Marketplace</Link>
            <Link to="/suppliers" className="hover:text-white transition-colors">Farmers & Hubs</Link>
            <Link to="/login" className="hover:text-white transition-colors">Sign In</Link>
            <Link to="/register" className="hover:text-white transition-colors">Join Farm2Vendor</Link>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-emerald-100/55">
          <span>Farm2Vendor © 2026 — Ghana B2B Fresh Farm Produce Marketplace</span>
          <span>Direct Farm-to-Kitchen Fulfillment</span>
        </div>
      </footer>
    </div>
  );
}
