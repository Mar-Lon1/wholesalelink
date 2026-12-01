import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useCart } from './hooks/useCart';

// Layouts & Overlays
import PublicLayout from './components/PublicLayout';
import DashboardLayout from './components/DashboardLayout';
import CartDrawer from './components/CartDrawer';
import CheckoutModal from './components/CheckoutModal';
import { PageLoader } from './components/Spinner';

// Pages
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProductCataloguePage from './pages/ProductCataloguePage';
import ProductDetailPage from './pages/ProductDetailPage';
import SuppliersPage from './pages/SuppliersPage';
import SupplierDetailPage from './pages/SupplierDetailPage';
import DashboardPage from './pages/DashboardPage';
import OrdersPage from './pages/OrdersPage';
import OrderDetailPage from './pages/OrderDetailPage';
import ProfilePage from './pages/ProfilePage';
import WholesalerProductsPage from './pages/WholesalerProductsPage';
import ProductFormPage from './pages/ProductFormPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import VendorRequestsPage from './pages/VendorRequestsPage';
import ProduceRequestFormPage from './pages/ProduceRequestFormPage';
import ProduceRequestDetailPage from './pages/ProduceRequestDetailPage';
import BuyerRequestsPage from './pages/BuyerRequestsPage';
import FarmerOffersPage from './pages/FarmerOffersPage';

const DASHBOARD_PATHS = [
  '/dashboard',
  '/my-products',
  '/orders',
  '/profile',
  '/admin',
  '/requests',
  '/buyer-requests',
  '/my-offers',
];

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><PageLoader /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RoleRoute({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><PageLoader /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/dashboard'} replace />;
  return children;
}

function PublicAuthRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><PageLoader /></div>;
  if (user) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/dashboard'} replace />;
  return children;
}

function AppContent() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { cart, addToCart, removeFromCart, updateQty, clearCart, itemCount, total } = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  function handleOpenCheckout() {
    setCartOpen(false);
    setCheckoutOpen(true);
  }

  function handleOrderPlaced(createdOrder) {
    clearCart();
    navigate(`/orders/${createdOrder.id}`);
  }

  const isDashboardRoute =
    DASHBOARD_PATHS.some((p) => location.pathname.startsWith(p)) ||
    (Boolean(user) && (location.pathname.startsWith('/products') || location.pathname.startsWith('/suppliers')));

  const Layout = isDashboardRoute && user ? DashboardLayout : PublicLayout;

  return (
    <>
      <Layout cart={{ ...cart, itemCount, total }} onCartOpen={() => setCartOpen(true)}>
        <Routes>
          {/* Public / Marketplace routes */}
          <Route path="/" element={<HomePage onAddToCart={addToCart} />} />
          <Route
            path="/login"
            element={
              <PublicAuthRoute>
                <LoginPage />
              </PublicAuthRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicAuthRoute>
                <RegisterPage />
              </PublicAuthRoute>
            }
          />
          <Route
            path="/products"
            element={<ProductCataloguePage onAddToCart={addToCart} />}
          />
          <Route
            path="/products/:id"
            element={
              <ProductDetailPage
                onAddToCart={addToCart}
                onCartOpen={() => setCartOpen(true)}
              />
            }
          />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route
            path="/suppliers/:id"
            element={<SupplierDetailPage onAddToCart={addToCart} />}
          />

          {/* Authenticated routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <ProtectedRoute>
                <OrderDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* Wholesaler-only product management routes */}
          <Route
            path="/my-products"
            element={
              <RoleRoute role="WHOLESALER">
                <WholesalerProductsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/my-products/new"
            element={
              <RoleRoute role="WHOLESALER">
                <ProductFormPage />
              </RoleRoute>
            }
          />
          <Route
            path="/my-products/:id/edit"
            element={
              <RoleRoute role="WHOLESALER">
                <ProductFormPage />
              </RoleRoute>
            }
          />

          {/* Demand-driven Produce Requests (Vendor) & Buyer Requests / Offers (Farmer) */}
          <Route
            path="/requests"
            element={
              <RoleRoute role="RETAILER">
                <VendorRequestsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/requests/new"
            element={
              <RoleRoute role="RETAILER">
                <ProduceRequestFormPage />
              </RoleRoute>
            }
          />
          <Route
            path="/requests/:id/edit"
            element={
              <RoleRoute role="RETAILER">
                <ProduceRequestFormPage />
              </RoleRoute>
            }
          />
          <Route
            path="/requests/:id"
            element={
              <ProtectedRoute>
                <ProduceRequestDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer-requests"
            element={
              <ProtectedRoute>
                <BuyerRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-offers"
            element={
              <RoleRoute role="WHOLESALER">
                <FarmerOffersPage />
              </RoleRoute>
            }
          />

          {/* Admin-only oversight console */}
          <Route
            path="/admin"
            element={
              <RoleRoute role="ADMIN">
                <AdminDashboardPage />
              </RoleRoute>
            }
          />

          {/* 404 fallback */}
          <Route
            path="*"
            element={
              <div className="page-container py-16 text-center flex flex-col items-center gap-4">
                <span className="text-6xl font-extrabold text-slate-300">404</span>
                <h1 className="text-2xl font-bold text-slate-900">Page Not Found</h1>
                <p className="text-slate-500 max-w-sm text-sm">
                  The page you are looking for does not exist or may have moved.
                </p>
                <Link to="/" className="btn-primary btn-sm mt-2">
                  Return to Marketplace Home
                </Link>
              </div>
            }
          />
        </Routes>
      </Layout>

      {/* Cart Drawer for Approved Retailers */}
      {cartOpen && (
        <CartDrawer
          cart={{ ...cart, itemCount, total }}
          onUpdateQty={updateQty}
          onRemove={removeFromCart}
          onClear={clearCart}
          onClose={() => setCartOpen(false)}
          onCheckout={handleOpenCheckout}
        />
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <CheckoutModal
          isOpen={checkoutOpen}
          onClose={() => setCheckoutOpen(false)}
          cart={{ ...cart, itemCount, total }}
          onOrderPlaced={handleOrderPlaced}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
