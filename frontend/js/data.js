/* AuraFit catalog helpers + categories.
   Each category has its own page (see `file`) that holds its 10 products; js/catalog.js builds the PRODUCTS list from them. */
const IMG = id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=85`;

const CATS = [
  { name: "Home", file: "home-decor.html", icon: "🏠", blurb: "Soft corners, calm rooms", cover: "1494438639946-1ebd1d20bf85" },
  { name: "Electronics", file: "electronics.html", icon: "⚡", blurb: "Gadgets that earn their desk space", cover: "1498049794561-7780e7231661" },
  { name: "Clothing", file: "clothing.html", icon: "👕", blurb: "Easy layers, made to be worn", cover: "1483985988355-763728e1935b" },
  { name: "Shoes", file: "shoes.html", icon: "👟", blurb: "From first step to last light", cover: "1542291026-7eec264c27ff" },
  { name: "Jewelry", file: "jewelry.html", icon: "💍", blurb: "Small shine, big mood", cover: "1617038220319-276d3cfab638" },
  { name: "Beauty", file: "beauty.html", icon: "✨", blurb: "Glow rituals for every day", cover: "1608248543803-ba4f8c70ae0b" },
  { name: "Accessories", file: "accessories.html", icon: "🕶️", blurb: "The finishing touch", cover: "1584917865442-de89df76afd3" },
  { name: "Bags", file: "bags.html", icon: "👜", blurb: "Carry your day in style", cover: "1553062407-98eeb64c6a62" },
  { name: "Sports", file: "sports.html", icon: "🏃", blurb: "Move better, feel stronger", cover: "1517836357463-d25dfeac3438" },
  { name: "Kitchen", file: "kitchen.html", icon: "🍳", blurb: "Everyday essentials for your kitchen", cover: "1556911220-bff31c812dba" }
];

/* Currency: all prices are in PKR */
const money = n => "Rs " + Math.round(Number(n)).toLocaleString("en-PK");

/* Look a product up by id (PRODUCTS comes from js/catalog.js) */
const byId = id => PRODUCTS.find(p => p.id === id);

/* Image paths: full links (https://...) are used as-is; anything else is treated as a path from the
   project folder (e.g. assets/products/shoe.jpg). */
const imgSrc = s => /^(https?:|data:|\/)/i.test(s) ? s : (document.documentElement.dataset.base || "") + s;
