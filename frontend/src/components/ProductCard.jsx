import { MapPin, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProductImage } from '../utils/produceImages';

export default function ProductCard({ product, onAddToCart, compact = false }) {
  const supplier = product.wholesaler?.profile;
  const imgSrc = getProductImage(product);
  const outOfStock =
    product.availableQuantity === 0 ||
    product.availableQuantity < (product.minimumOrderQuantity || 1);

  return (
    <div className="card overflow-hidden flex flex-col group hover:shadow-card hover:border-brand/30 transition-all duration-200">
      {/* Product Photo */}
      <Link to={`/products/${product.id}`} className="relative block aspect-[4/3] bg-cream overflow-hidden">
        <img
          src={imgSrc}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        {!compact && (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/95 text-brand-forest shadow-sm backdrop-blur-sm">
            {product.category}
          </span>
        )}
        <span
          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm ${
            outOfStock
              ? 'bg-red-600 text-white'
              : product.availableQuantity > 10
              ? 'bg-brand-forest/90 text-white'
              : 'bg-amber-500 text-white'
          }`}
        >
          {outOfStock ? 'Out of stock' : `${product.availableQuantity} avail.`}
        </span>
      </Link>

      {/* Card Body */}
      <div className="p-3.5 sm:p-4 flex flex-col gap-2 flex-1">
        <Link
          to={`/products/${product.id}`}
          className="font-bold text-slate-900 text-sm leading-snug line-clamp-1 group-hover:text-brand transition-colors"
        >
          {product.name}
        </Link>

        {!compact && supplier && (
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <Link
              to={`/suppliers/${product.wholesalerId}`}
              className="font-medium text-slate-700 hover:text-brand truncate"
            >
              {supplier.businessName}
            </Link>
            <span className="flex items-center gap-0.5 shrink-0 text-[11px] text-slate-400">
              <MapPin className="w-3 h-3" />
              {supplier.location?.split(',')[0]}
            </span>
          </div>
        )}

        {!compact && (
          <p className="text-[11px] text-slate-500">
            Min. order: <span className="font-semibold text-slate-700">{product.minimumOrderQuantity} {product.unit}</span>
          </p>
        )}

        {/* Price + Action Row */}
        <div className="mt-auto pt-2 flex items-center justify-between gap-2 border-t border-surface-border/70">
          <div className="min-w-0">
            <p className="text-base font-extrabold text-brand-forest leading-tight">
              GH₵ {Number(product.price).toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-500 truncate">/ {product.unit}</p>
          </div>

          {onAddToCart ? (
            <button
              id={`add-to-cart-${product.id}`}
              type="button"
              onClick={() => onAddToCart(product)}
              disabled={outOfStock}
              aria-label={`Add ${product.name} to cart`}
              title="Add to cart"
              className="w-9 h-9 rounded-full bg-brand hover:bg-brand-light text-white flex items-center justify-center shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <ShoppingCart className="w-4 h-4" />
            </button>
          ) : (
            <Link
              to={`/products/${product.id}`}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-primary-50 text-brand hover:bg-brand hover:text-white transition-colors shrink-0"
            >
              View
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
