# AuraFit Backend (Node.js + Express + SQLite)

## Setup (sirf pehli dafa)
1. Is `backend` folder ko apni website ke folder ke ANDAR rakho (jahan index.html, cart.html waghera hain):

   ```
   aurafit/            <- aapki website
     index.html
     cart.html
     css/  js/  ...
     backend/          <- ye folder
   ```
2. Terminal kholo `backend` folder mein aur chalao:
   ```
   npm install
   npm run seed
   npm start
   ```
3. Browser mein kholo: http://localhost:3000  (website + API dono yahin se chalenge)

`npm run seed` admin account aur 6 sample products bana deta hai:
- Admin: `admin@aurafit.com` / `Admin@123`  (login ke baad password change karna)

## API endpoints

### Auth
| Method | URL | Body |
|---|---|---|
| POST | /api/auth/register | `{ name, email, password }` |
| POST | /api/auth/login | `{ email, password }` |
| GET | /api/auth/me | (token chahiye) |

Login/register ka response: `{ token, user }`. Token ko `localStorage` mein save karo aur har
protected request mein header bhejo: `Authorization: Bearer <token>`

### Products
| Method | URL | Note |
|---|---|---|
| GET | /api/products | filters: `category, q, min, max, sort (price_asc/price_desc/newest), page, limit` |
| GET | /api/products/categories | categories + count |
| GET | /api/products/:id | single product |
| POST | /api/products | admin only: `{ name, category, price, description, image, stock }` |
| PUT | /api/products/:id | admin only |
| DELETE | /api/products/:id | admin only |

### Cart (login zaroori)
| Method | URL | Body |
|---|---|---|
| GET | /api/cart | |
| POST | /api/cart | `{ productId, quantity }` |
| PUT | /api/cart/:productId | `{ quantity }` (0 = remove) |
| DELETE | /api/cart/:productId | |
| DELETE | /api/cart | cart khali |

### Orders (login zaroori)
| Method | URL | Body |
|---|---|---|
| POST | /api/orders | `{ fullName, phone, address, city, paymentMethod? }` (cart se order banta hai) |
| GET | /api/orders | apne orders (admin: `?all=1` se sab) |
| GET | /api/orders/:id | |
| PUT | /api/orders/:id/status | admin only: `{ status }` pending/confirmed/shipped/delivered/cancelled |

## Frontend se call karne ka example
```js
const res = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});
const data = await res.json();
if (res.ok) localStorage.setItem('token', data.token);
else alert(data.error);
```

## Deploy se pehle
- `JWT_SECRET` environment variable set karo (koi lamba random string).
- Admin ka default password badlo.
