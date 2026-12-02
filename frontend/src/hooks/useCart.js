import { useState } from 'react';

/**
 * Cart state hook — manages per-wholesaler cart state in memory
 * and strictly prevents cart quantities from exceeding available stock.
 * Returns { cart, addToCart, removeFromCart, updateQty, clearCart, itemCount, total }
 */
export function useCart() {
  const [cart, setCart] = useState({
    wholesalerId: null,
    items: [], // { product, quantity }
  });

  function addToCart(product, quantity) {
    const requestedQty = Number.parseInt(quantity, 10);
    const availableStock = Number(product?.availableQuantity ?? 0);

    if (!product || availableStock <= 0) {
      throw new Error(`"${product?.name || 'This product'}" is currently out of stock.`);
    }

    if (Number.isNaN(requestedQty) || requestedQty < 1) {
      throw new Error('Quantity must be at least 1.');
    }

    if (cart.wholesalerId && cart.wholesalerId !== product.wholesalerId) {
      throw new Error(
        'Your cart already has items from another supplier. Clear the cart first to add from this supplier.'
      );
    }

    const existing = cart.items.find((i) => i.product.id === product.id);
    const currentInCart = existing ? existing.quantity : 0;
    const nextTotalQty = currentInCart + requestedQty;

    if (nextTotalQty > availableStock) {
      const remainingCanAdd = Math.max(0, availableStock - currentInCart);
      if (remainingCanAdd === 0) {
        throw new Error(
          `You already have all ${availableStock} available ${product.unit} of "${product.name}" in your cart.`
        );
      }
      throw new Error(
        `Only ${availableStock} ${product.unit} of "${product.name}" in stock (you already have ${currentInCart} in your cart; you can add up to ${remainingCanAdd} more).`
      );
    }

    setCart((prev) => {
      if (prev.wholesalerId && prev.wholesalerId !== product.wholesalerId) {
        return prev;
      }

      const prevExisting = prev.items.find((i) => i.product.id === product.id);
      if (prevExisting) {
        const clampedQty = Math.min(availableStock, prevExisting.quantity + requestedQty);
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.product.id === product.id ? { product, quantity: clampedQty } : i
          ),
        };
      }

      return {
        wholesalerId: product.wholesalerId,
        items: [...prev.items, { product, quantity: Math.min(availableStock, requestedQty) }],
      };
    });
  }

  function updateQty(productId, quantity) {
    const nextQty = Number.parseInt(quantity, 10);
    if (Number.isNaN(nextQty) || nextQty < 1) return removeFromCart(productId);

    setCart((prev) => ({
      ...prev,
      items: prev.items.map((i) => {
        if (i.product.id !== productId) return i;
        const maxStock = Math.max(0, Number(i.product.availableQuantity ?? 0));
        if (maxStock === 0) return i;
        return { ...i, quantity: Math.min(nextQty, maxStock) };
      }),
    }));
  }

  function removeFromCart(productId) {
    setCart((prev) => {
      const items = prev.items.filter((i) => i.product.id !== productId);
      return { wholesalerId: items.length === 0 ? null : prev.wholesalerId, items };
    });
  }

  function clearCart() {
    setCart({ wholesalerId: null, items: [] });
  }

  const itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const total = cart.items.reduce((sum, i) => sum + parseFloat(i.product.price) * i.quantity, 0);

  return { cart, addToCart, removeFromCart, updateQty, clearCart, itemCount, total };
}
