import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  User,
  LogOut,
  ShoppingCart,
  Menu,
  X,
  ShieldCheck,
  Users,
  CheckCircle2,
  Store,
  Clock,
  FilePlus2,
  HandCoins,
  Megaphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from './BrandLogo';
import NotificationBell from './NotificationBell';

function getNavItems(role) {
  if (role === 'ADMIN') {
    return [
      { to: '/admin', exact: true, icon: ShieldCheck, label: 'Admin Dashboard' },
      { to: '/admin?view=users', icon: Users, label: 'Users' },
      { to: '/admin?view=pending', icon: CheckCircle2, label: 'Verification' },
      { to: '/buyer-requests', icon: Megaphone, label: 'Buyer Requests' },
      { to: '/orders', icon: ClipboardList, label: 'Orders' },
      { to: '/products', icon: Package, label: 'Products' },
      { to: '/profile', icon: User, label: 'Profile' },
    ];
  }
  if (role === 'WHOLESALER') {
    return [
      { to: '/dashboard', exact: true, icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/my-products', icon: Package, label: 'My Products' },
      { to: '/buyer-requests', icon: Megaphone, label: 'Buyer Requests' },
      { to: '/my-offers', icon: HandCoins, label: 'My Offers' },
      { to: '/orders', icon: ClipboardList, label: 'Orders' },
      { to: '/profile', icon: User, label: 'Profile' },
    ];
  }
  return [
    { to: '/dashboard', exact: true, icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/requests', icon: FilePlus2, label: 'Request Produce' },
    { to: '/products', icon: Store, label: 'Browse Products' },
    { to: '/orders', icon: ClipboardList, label: 'My Orders' },
    { to: '/profile', icon: User, label: 'Profile' },
  ];
}

function getInitials(name, email) {
  const source = (name || email || 'WL').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function DashboardLayout({ children, cart, onCartOpen }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  function isActiveItem(item) {
    if (item.to.includes('?')) {
      return `${location.pathname}${location.search}` === item.to;
    }
    if (item.exact) {
      return location.pathname === item.to && !location.search;
    }
    return location.pathname.startsWith(item.to);
  }

  async function handleLogout() {
    setDrawerOpen(false);
    await logout();
    navigate('/login');
  }

  const displayName = user?.profile?.businessName || user?.email || 'Account';
  const initials = getInitials(user?.profile?.contactName || user?.profile?.businessName, user?.email);
  const roleTag =
    user?.role === 'ADMIN'
      ? 'Administrator'
      : user?.role === 'WHOLESALER'
      ? 'Farmer / Wholesaler'
      : 'Food Vendor';

  function SidebarContent({ onNavigate }) {
    return (
      <div className="flex flex-col h-full bg-brand-sidebar text-white">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link to="/" onClick={onNavigate}>
            <BrandLogo variant="dark" />
          </Link>
          {onNavigate && (
            <button
              type="button"
              onClick={onNavigate}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 px-3 py-5 flex flex-col gap-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActiveItem(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-emerald-100/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Logout */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            id="sidebar-logout-btn"
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-emerald-100/75 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-surface-muted text-slate-800">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-2xl">
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white/95 backdrop-blur border-b border-surface-border sticky top-0 z-30 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Left: Mobile Menu & Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="mobile-menu-btn"
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:bg-surface-muted"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/" className="lg:hidden">
              <BrandLogo variant="light" />
            </Link>
            <Link
              to="/"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              Public Marketplace
            </Link>
          </div>

          {/* Right: Status pill, Cart, User Chip */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user && user.role !== 'ADMIN' && user.approvalStatus !== 'APPROVED' && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  user.approvalStatus === 'REJECTED'
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {user.approvalStatus === 'REJECTED' ? 'Not Approved' : 'Pending Approval'}
              </span>
            )}

            <NotificationBell />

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

            <Link
              to="/profile"
              className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full border border-surface-border hover:bg-surface-muted transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-brand-forest text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </span>
              <div className="hidden sm:block text-left leading-tight max-w-[160px]">
                <p className="text-xs font-bold text-slate-800 truncate">{displayName}</p>
                <p className="text-[10px] text-slate-500">{roleTag}</p>
              </div>
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 min-w-0 dashboard-shell">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
