import { A11Y_QUERIES, THEME_ATTRIBUTE, THEME_STORAGE_KEY } from './constants';

/**
 * Blocking inline script injected into <head> before any stylesheet paints.
 * It resolves the persisted preference (or system scheme) synchronously and
 * sets `data-theme` on <html> so the first painted frame already has the
 * correct palette — flash of incorrect theme is impossible.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  THEME_STORAGE_KEY,
)},s=localStorage.getItem(k),p=(s==='obsidian'||s==='slate'||s==='system')?s:'obsidian',m=window.matchMedia(${JSON.stringify(
  A11Y_QUERIES.darkScheme,
)}).matches,r=p==='system'?(m?'obsidian':'slate'):p,d=document.documentElement;d.setAttribute(${JSON.stringify(
  THEME_ATTRIBUTE,
)},r);d.style.colorScheme=r==='slate'?'light':'dark';}catch(e){}})();`;

export const REDUCED_MOTION_QUERY = A11Y_QUERIES.reducedMotion;
