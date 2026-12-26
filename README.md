# Shorouk — Fashion Store Landing Page

A responsive, self-contained landing page for a fashion/clothing store.

## Open it
Double-click `index.html`, or serve the folder locally:

```powershell
npx serve .
```

## What's included
- `index.html` — semantic page markup (announcement bar, header with collection mega-menu, split-door entry sequence, hero, benefits, collections, new arrivals, brand story, scroll-driven horizontal lookbook, campaign, testimonials, newsletter, footer)
- `styles.css` — sunrise-inspired editorial styling, atmospheric grain, glass panels, magnetic buttons, custom cursor, responsive down to mobile, reduced-motion & no-JS fallbacks
- `script.js` — working cart drawer, wishlist, category filters, color swatches, product search, newsletter validation, mobile nav, entry sequence, scroll progress, parallax & horizontal lookbook motion (single rAF loop)
- `fonts.css` + `assets/fonts/` — self-hosted Cormorant Garamond & DM Sans variable fonts
- `assets/images/` — locally saved fashion photography (works offline)

## Customize
- **Brand name / colors:** edit `--accent`, `--bg`, `--ink` at the top of `styles.css`, and the `SHOROUK` text in `index.html`.
- **Products:** each `.product-card` in `index.html` has `data-id`, `data-name`, `data-price`, and `data-category` attributes; the JS catalog builds itself from these, so editing the card updates the cart and search too.
- **Free shipping threshold:** `FREE_SHIPPING` in `script.js` (default `150`).
- **Checkout:** the checkout button currently shows a demo message; connect it to your payment provider or cart backend when ready.

Cart and wishlist are saved in the browser's `localStorage`.
