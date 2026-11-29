import tomatoesPeppersImg from '../assets/produce/tomatoes-peppers.jpg';
import leafyGreensImg from '../assets/produce/leafy-greens.jpg';
import grainsMaizeImg from '../assets/produce/grains-maize.jpg';
import onionsShallotsImg from '../assets/produce/onions-shallots.jpg';
import tubersPlantainsImg from '../assets/produce/tubers-plantains-fruits.jpg';
import eggsDairyImg from '../assets/produce/eggs-dairy-protein.jpg';
import heroMarketImg from '../assets/hero-market.jpg';

/**
 * Resolves an authentic agricultural produce image for any Product or OrderItem
 * based on its name or category without requiring database schema changes.
 */
export function getProductImage(productOrItem) {
  if (!productOrItem) return tomatoesPeppersImg;
  const text = `${productOrItem.name || productOrItem.productName || ''} ${productOrItem.category || ''}`.toLowerCase();

  if (text.includes('onion') || text.includes('shallot') || text.includes('garlic')) {
    return onionsShallotsImg;
  }
  if (
    text.includes('leaf') ||
    text.includes('green') ||
    text.includes('kontomire') ||
    text.includes('gboma') ||
    text.includes('spinach') ||
    text.includes('cabbage') ||
    text.includes('okra') ||
    text.includes('herb')
  ) {
    return leafyGreensImg;
  }
  if (
    text.includes('egg') ||
    text.includes('milk') ||
    text.includes('dairy') ||
    text.includes('chicken') ||
    text.includes('poultry') ||
    text.includes('guinea') ||
    text.includes('goat') ||
    text.includes('beef') ||
    text.includes('pork') ||
    text.includes('meat')
  ) {
    return eggsDairyImg;
  }
  if (
    text.includes('maize') ||
    text.includes('corn') ||
    text.includes('rice') ||
    text.includes('grain') ||
    text.includes('bean') ||
    text.includes('cowpea') ||
    text.includes('groundnut') ||
    text.includes('oil') ||
    text.includes('palm') ||
    text.includes('ginger')
  ) {
    return grainsMaizeImg;
  }
  if (
    text.includes('yam') ||
    text.includes('cassava') ||
    text.includes('potato') ||
    text.includes('cocoyam') ||
    text.includes('tuber') ||
    text.includes('plantain') ||
    text.includes('banana') ||
    text.includes('pineapple') ||
    text.includes('orange') ||
    text.includes('melon') ||
    text.includes('pawpaw') ||
    text.includes('fruit')
  ) {
    return tubersPlantainsImg;
  }
  if (text.includes('tomato') || text.includes('pepper') || text.includes('chili') || text.includes('shito') || text.includes('garden egg') || text.includes('vegetable')) {
    return tomatoesPeppersImg;
  }

  return heroMarketImg;
}
