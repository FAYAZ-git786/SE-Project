# AuraFit — Responsive Frontend Demo

AuraFit is a multi-page ecommerce storefront frontend built with HTML, CSS, and vanilla JavaScript. It contains 70 demo products across seven categories and uses temporary public Unsplash image URLs.

## Pages
- `index.html` — homepage, categories, featured products
- `shop.html` — product grid, category filters, price sorting and query search
- `login.html` / `register.html` — demo account flows
- `cart.html` — cart quantity, removal and subtotal/shipping calculation
- `checkout.html` — demo order form; no payment is taken
- `orders.html` — order history stored in this browser
- `admin.html` — demo order summary for the demo admin account
- `image-search.html` — image upload preview; does not run AI image recognition
- `stylist.html` — rule-based product suggestions based on selected style/budget
- `electronics.html`, `clothing.html`, `shoes.html`, `jewelry.html`, `home-decor.html`, `beauty.html`, `accessories.html` — one page per category, each holding its own 10 products (names, prices, image links). See **Editing products** below
- `update-products.html` — optional owner tool: refreshes the product list before you upload the site

## Run locally
1. Extract the ZIP.
2. Open `AuraFit-Responsive-Website/index.html` in a browser, or open the folder in VS Code and use Live Server.
3. Internet access is needed for the Google Fonts and Unsplash demo images.

## Currency
All prices are in Pakistani Rupees (PKR) and are set per product inside its category page (see **Editing products**). Free delivery over Rs 15,000, otherwise Rs 250 — change this in `js/cart.js`.

## Demo limitations
- Cart, user accounts, and orders are stored in browser `localStorage` only.
- No backend server, SQL database connection, real authentication, or payment gateway is connected.
- The image-search page previews an uploaded image but does not identify it with AI.
- The stylist uses simple category and budget rules; it is not a live AI service.
- Demo admin login: `admin@aurafit.com` / `Admin@123` (do not use these demo credentials for real systems).

## Editing products
Each category has **one page** with its 10 products inside:

| Page | Category |
|---|---|
| `electronics.html` | Electronics |
| `clothing.html` | Clothing |
| `shoes.html` | Shoes |
| `jewelry.html` | Jewelry |
| `home-decor.html` | Home |
| `beauty.html` | Beauty |
| `accessories.html` | Accessories |

Open the page in VS Code. Every product is one block like this:

```html
<article class="product" id="p1" data-price="36100" data-old-price="0" data-featured="true" data-in-stock="true">
    <img src="https://images.unsplash.com/photo-...">
    <h3>Studio Wireless Headphones</h3>
    <p>Over-ear wireless headphones with rich, balanced sound.</p>
</article>
```

| What | Where |
|---|---|
| Image | `<img src="...">` — an `https://` link **or** a path such as `assets/products/my-photo.jpg` |
| Name | `<h3>` |
| Description | `<p>` |
| Price (PKR) | `data-price` — number only, no "Rs", no commas |
| Old price (shows a discount badge) | `data-old-price` — bigger than the price, or `0` for none |
| Show on home page "Picked for you" | `data-featured="true"` |
| Out of stock | `data-in-stock="false"` |
| Product code | `id` — must be unique across the whole site (`p1` … `p70`, new ones `p71`, …) |

**Add a product:** copy a whole `<article> … </article>` block, give it a new unique `id` and change the details.
**Remove a product:** delete its block. **Own photos:** put them in `assets/products/`.
Write `&amp;` if a name needs an &.

**Seeing your changes:** save and refresh the category page. After you have opened an edited category page once, the home page, shop, cart, stylist and photo search on the same computer show the new details too.

**Before you upload the site to a host (or send the folder to someone),** refresh the list that visitors see — pick one:
1. Open `update-products.html` in your browser, choose the whole project folder, click **Download products.js** and save it into the `js` folder (replace the old one). No install needed.
2. Or, with Node.js, run `node build-products.js` in the project folder.

## Source code locations
- Main UI styles: `css/style.css`
- Product names, prices and image links: the 7 category pages (`electronics.html` …). `js/products.js` is a generated snapshot of them — do not edit it by hand
- Category page behaviour: `js/category.js`; building the shared product list: `js/catalog.js`
- Categories and shared helpers (`money`, `byId`): `js/data.js`
- Shared UI and product card rendering: `js/ui.js`
- Homepage behaviour: `js/home.js`
- Shop search/filter/sorting: `js/shop.js` and `js/search.js`
- Cart behaviour: `js/cart.js` and `js/cart-page.js`
- Checkout/order flow: `js/checkout.js` and `js/orders.js`
- Image URL list and instructions: `IMAGE-SOURCES.md`

See `IMAGE-SOURCES.md` for the full list of image sources and how to replace them.
