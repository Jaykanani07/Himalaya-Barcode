# Inventory and Billing System: Technical Plan

This document describes a free-to-run inventory and billing system for a shop. It has a web app for the owner and admins, and a mobile app for staff. Everything runs on free tiers: Firebase for the backend, Expo and React Native for mobile, and a web app hosted on Firebase Hosting (or Vercel/AWS Amplify).

## Tech Stack at a Glance

The stack is TypeScript everywhere, with Firebase as the whole backend, so no separate Node server is needed.

| Part | Technology | Why |
| --- | --- | --- |
| Database | Cloud Firestore | Real-time sync to all 10 devices, offline cache, free tier |
| Login | Firebase Authentication | User ID and password, no server to run |
| Server rules | Firebase Security Rules | Enforces roles and hides prices on the server |
| Server code (only if needed) | Firebase Cloud Functions in Node.js | Creating users and other trusted tasks |
| Web app | Next.js with React and TypeScript | Admin screens, QR and barcode generation, iPhone web app |
| Android app | Expo with React Native and TypeScript | Camera scanning, offline, Bluetooth printing |
| iPhone | Web app added to the home screen (PWA) | Free, no Apple developer account |
| Barcodes | JsBarcode (Code 128) and `qrcode` | Free, run in the browser |
| Scanning on mobile | `expo-camera` | Reads Code 128 and QR |
| Scanning in browser | `html5-qrcode` or ZXing | Works on iPhone Safari |
| PDF | `expo-print` on mobile, browser print or jsPDF on web | Bill PDF |
| Printing | System print dialog first, Bluetooth ESC/POS on Android later | Printers connect to the phone, not to a server |
| Web hosting | Firebase Hosting or Vercel | Free HTTPS, easy deploys |
| Android builds | EAS Build, free plan | APK link and QR |

### Why Firebase and not a custom Node backend

This is the MERN idea with MongoDB and Express replaced by Firebase. React and Node.js skills still apply: the web app is React through Next.js, and any server code is Node.js in Cloud Functions. A separate Express server would need paid hosting to stay running, and it would not make printing easier, because the printer is connected to the phone or the browser, never to the server.

### Where Next.js fits

Next.js is used as a front end only. Pages talk to Firestore directly from the browser, and security comes from the Security Rules. Server-side Next.js features are not needed, so the web app can be exported as static pages if that is simpler to host.

### Hosting choice

Vercel's free Hobby plan is meant for non-commercial use, so a shop running its business on it should read the terms. Firebase Hosting is a free option that keeps everything in one place, and it fits a static Next.js export.

---

## 1. Goals and Constraints

- Manage products: name, current stock, price, and a unique barcode per product.
- Scan a barcode with the phone camera, see the product, and add or remove stock.
- Create bills from scanned products and print or save them as PDF.
- Keep stock history for every change: who, when, how much, before and after.
- Real-time sync across about 10 devices (4 iOS, 6 Android), including busy season when several people scan the same product at once.
- Roles and permissions: a super admin, admins, and employees, with different rights.
- No paid services. No Play Store or App Store release at first.
- Cameras on all 10 devices must be able to scan barcodes.

## 2. System Overview

There are three parts that all talk to one backend:

1. **Web app (Next.js / React).** Used by the super admin and admins. Creates the workspace, manages team members, roles, products, and generates the workspace QR code.
2. **Mobile app (Expo, React Native).** Used by staff on Android. Scans barcodes, shows product details, adds or removes stock, creates bills, prints.
3. **iOS access via web app (PWA).** Because free iOS installs are hard, the four iPhones use the web app added to the home screen. It has the same scan, stock and bill screens as the mobile app.
4. **Firebase backend.** Authentication, Firestore database, security rules, and optional Cloud Functions on the free tier.

All three clients read and write the same Firestore database, so every change shows up on every device within a second or two. Every stock change, whether from a scan or a bill, goes through the single Stock update module.

## 3. Technology Choices

- **Mobile:** Expo with React Native and TypeScript. Camera scanning with `expo-camera`, which reads barcodes and QR codes.
- **Web:** Next.js with React and TypeScript. Barcode scanning in the browser with `html5-qrcode` or ZXing.
- **Backend:** Firebase Authentication, Cloud Firestore, Firebase Security Rules.
- **Barcode generation:** JsBarcode in the web app, using the Code 128 format. Code 128 is reliable with phone cameras and accepts letters and numbers.
- **QR generation:** `qrcode` library in the web app, for the workspace QR and the Android build QR.
- **PDF:** `expo-print` on mobile, and browser print or jsPDF on web.
- **Printing:** system print dialog first, then Bluetooth thermal printer support later (see section 10).
- **Hosting:** Firebase Hosting (or Vercel / AWS Amplify).
- **Builds:** EAS Build free plan for Android APK, with a QR code or link for staff to download.

## 4. Modules and How They Connect

### 4.1 Authentication module
Handles login with User ID and password only (no Workspace ID field and no Workspace QR step). It uses Firebase Authentication with email and password, mapping each globally unique User ID to a non-colliding internal email (`userid@inventory.local`) behind the scenes. The platform Super Admin is created via a one-time Node.js Admin SDK seed script (`firebase/scripts/seed-super-admin.js`) with custom claims (`role: "superAdmin"`). After login, the app loads the user's profile and routes by role: `superAdmin` goes to Workspace Management, while admins and employees go straight into their assigned workspace. Disabled users are blocked.

### 4.2 Workspace module
Only the Super Admin can create, rename, list, and open workspaces. Creating a workspace asks only for the workspace name (e.g. `Himalaya`), automatically generating an internal unique `workspaceId` and barcode prefix without exposing IDs in the UI. All workspace data (`users`, `roles`, `products`, `stockHistory`, `bills`, `counters`) stores its `workspaceId` so multiple workspaces stay completely isolated.

### 4.3 Team and Roles module
Inside any workspace, the Super Admin or an admin creates team members with a User ID (globally unique across all workspaces), password, and role. Only the Super Admin can create workspaces and admin accounts; workspace admins can manage employees only. Roles are stored on the user profile (with custom claim verification supported in Firestore Rules). Public self-signup and first-time-setup screens are disabled.

### 4.4 Permissions module
A fixed list of permissions: scan product, view price, add stock, remove stock, create bill, view history, edit product, manage team. Each role is a set of these permissions. The mobile and web screens hide what the role cannot use, and the Firebase Security Rules enforce the same thing on the server, so hiding a price is real and not only cosmetic.

### 4.5 Product module
Create, edit, and archive products. Each product has a name, price, current stock, unit, a unique barcode value, and optional fields like category and low stock level. The barcode value is generated by the system when the product is created and never changes. This module feeds the Barcode module, the Scan module, and the Billing module.

### 4.6 Barcode module
Generates a Code 128 barcode image from the product's barcode value, in the web app. The admin can print barcode labels as a sheet and stick them on the products. The same module decodes scans on mobile and web, then hands the barcode value to the Scan module.

### 4.7 Scan module
Opens the camera, reads a barcode, and looks up the product by barcode value in the workspace. It then shows the name, the current stock, and the price if the role allows it. At the bottom are two actions, Add stock and Remove stock. The Scan module calls the Stock module to apply the change.

### 4.8 Stock module
The only place where stock changes. Every change is applied with a Firestore transaction or an atomic increment, and at the same time a history entry is written. This is what keeps the numbers right when several phones change the same product together (see section 6).

### 4.9 History module
A log of every stock change with the product, user, time, change amount, stock before, and stock after. It can be filtered by product, user, or date. Admins see all history, and employees may see only their own, depending on permissions.

### 4.10 Billing module
Creates a bill from scanned products. Each scan adds a line with quantity and price. When the bill is finished, the module removes the stock for every line through the Stock module, saves the bill, and creates a PDF. Bill numbers are generated in order per workspace.

### 4.11 Print and PDF module
Turns a saved bill into a PDF and sends it to a printer or shares it. It uses the system print dialog at first.

### 4.12 Sync module
Not a separate screen. It is Firestore real-time listeners in the app. Screens subscribe to products and stock, so any change from any device shows up everywhere. Firestore also keeps a local copy on the phone, so the app keeps working for a short time when the internet drops, and syncs when it returns.

### 4.13 Optional Workspace QR module
The web app includes an optional Workspace QR screen for reference, though login and onboarding on both web and mobile no longer require scanning a Workspace QR or typing a Workspace ID.

## 5. Data Model (Firestore)

Collections are kept simple, with the workspace ID on every workspace-scoped document:

- `workspaces/{workspaceId}`: auto-generated `id`, `name`, `prefix`, `ownerId`, `allowNegativeStock`, `createdAt` (plus optional `joinCode` / `qrVersion`).
- `users/{userId}`: `workspaceId` (`null` for `superAdmin`, string for workspace staff), `displayName`, `loginId` (globally unique), `roleId`, `roleName`, `permissions`, `active`.
- `roles/{roleId}`: `workspaceId`, `name`, list of permissions. Workspace built-in roles are `admin`, `employeeFull`, and `employeeScanOnly`; `superAdmin` is platform-level. Custom roles can be added.
- `products/{productId}`: `workspaceId`, `name`, `stock`, `unit`, `barcode`, `category`, `lowStockLevel`, `archived`, `updatedAt` (with price in `products/{productId}/private/pricing`).
- `stockHistory/{entryId}`: `workspaceId`, `productId`, `userId`, `type` (`add`, `remove`, `bill`), `amount`, `stockBefore`, `stockAfter`, `billId` if any, `createdAt`.
- `bills/{billId}`: `workspaceId`, `billNumber`, `createdBy`, `createdAt`, `customerName` if any, `lines` (`productId`, `name`, `price`, `quantity`), `tax` (kept empty/0 for future use), `total`.
- `counters/{workspaceId}`: next bill number and barcode running counter.

Firestore indexes are needed for barcode lookup per workspace, and for history by product and date.

## 6. Real-Time Sync and Concurrent Stock Changes

All 10 devices stay in sync because every screen listens to Firestore with real-time listeners, and every stock change is atomic.

- **Listeners:** product detail / on-screen product lists subscribe with `onSnapshot` (never loading thousands of products at once). When any device changes stock, the others update within about a second.
- **Atomic changes:** the app never writes a new total such as `stock = 17`. It asks Firestore to add or subtract an amount using `increment` or a transaction. If two phones remove 2 pieces at the same time, the stock drops by 4, not 2.
- **Transaction for bills:** a bill touches many products. The bill is saved in one transaction that checks stock for every line, subtracts it, writes the history entries, and stores the bill. If one product lacks stock, nothing is saved, and the user sees which line failed.
- **Negative stock:** a Security Rule or transaction blocks stock below zero. The admin can allow negative stock with a setting if the shop sells before it records arrivals.
- **Offline:** Firestore keeps a local cache on Android and iOS. Scans and stock changes made offline are queued and sent when the internet returns. Increments merge correctly after reconnect. The app shows a small offline badge so staff know.
- **Free tier fit:** Firestore's free tier gives about 50,000 reads and 20,000 writes per day. A shop with 10 devices fits if listeners are limited to the screens in use and product lists are not reloaded in full on every scan.

## 7. Security and Permissions

Security is enforced on the server in Firebase Security Rules. Hiding a button in the app is not security by itself.

### 7.1 Roles

| Role | Scan & view | See price | Add stock | Remove stock | Create bill | View history | Edit products | Manage team |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Super admin | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Admin | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Employees only |
| Employee (full) | Yes | Yes | Yes | Yes | Yes | Own only | No | No |
| Employee (scan only) | Yes | No | No | No | No | No | No | No |

The super admin can define custom roles by choosing any set of permissions.

### 7.2 Rules in Firestore

- Every read and write requires a signed-in user.
- A user can only read and write documents whose `workspaceId` matches their own.
- Price is stored in a separate document, `products/{id}/private/pricing`, so a role without the see-price permission cannot read it at all, even by calling Firebase directly.
- Stock can change only through an allowed amount, and every stock change must come with a matching history entry.
- Only admins and the super admin can create or edit products, and only the super admin can create admins.
- History entries can be created but never edited or deleted.

### 7.3 Login and Multi-Workspace Routing

1. A one-time script (`firebase/scripts/seed-super-admin.js`) creates the `superAdmin` account with Auth custom claims (`role: "superAdmin"`) and saves credentials locally in `.env` (never committed to Git). Public setup/sign-up is disabled.
2. Super Admin logs in with User ID and password on web or mobile and lands on Workspace Management, where they create workspaces by name (auto-generated internal IDs), rename them, and open any workspace to manage its team, roles, and products.
3. Admins and employees log in with their globally unique User ID (`<loginId>@inventory.local`) and password — no Workspace ID field or Workspace QR step — and route directly into their assigned workspace.
4. Disabled users (`active == false`) are signed out and blocked by Firestore Security Rules.

Because the project runs on the free Spark plan (without Cloud Functions), team members added in the web app are created through a secondary Firebase Auth instance (`secondaryAuth`). Firestore Security Rules verify custom claims (`request.auth.token.role == "superAdmin"`, plus optional `workspaceId` / `role` claims) with safe `users/{uid}` fallback for browser-created workspace staff, enforcing strict workspace isolation and allowing only the Super Admin to create workspaces and admins.

## 8. Barcode and Scanning Details

- **Format:** Code 128. It is compact, handles letters and numbers, and phone cameras read it reliably, even on small labels.
- **Barcode value:** a short unique code per product, for example the workspace prefix plus a running number such as `XYZ-000123`. The system generates it once, stores it on the product, and never reuses it.
- **Generation:** the web app draws the barcode with JsBarcode and offers a label sheet to print, with the product name under each barcode.
- **Scanning on Android:** `expo-camera` with barcode scanning enabled for Code 128 and QR. A scan returns the text, and the app finds the product where barcode equals that text and workspace matches.
- **Scanning on iOS web app:** browser `BarcodeDetector` is not available on iPhone Safari, so the web app uses `html5-qrcode` or ZXing from the camera stream. Labels should be at least 3 cm wide.
- **Duplicates:** the Product module rejects a barcode value that already exists in the workspace.
- **Unknown barcode:** the scan screen shows "Product not found", and admins see a button to create a product with that code.
- **Scan speed:** after a successful scan the camera pauses for one second, so one scan does not add the same item twice by accident.

## 9. Android and iOS Plan

### 9.1 Android
- Build with EAS Build on the free plan using the `preview` profile, which produces an APK.
- The build page gives a link and a QR code. Staff scan it, download the APK, and allow installs from that source once.
- Camera, Firestore sync, offline cache, PDF, and printing all work in this build.
- Updates: a new build means a new APK. For small changes, Expo's EAS Update can push JavaScript changes without a new APK.

### 9.2 iOS
- Installing a native iOS build on a real iPhone needs Apple code signing (paid Apple Developer account, ~\$99/year).
- Free route chosen for this project: the web app, added to the home screen from Safari (PWA). It runs full screen like an app, uses the camera, and syncs live with Firestore.
- The web app must be served over HTTPS (Firebase Hosting provides this by default).
- Limits on iOS web: no Bluetooth printing from the browser, so printing goes through the iOS share and print dialog to an AirPrint printer, or the bill PDF is shared to another device. Camera permission must be granted again if the user clears Safari data.

### 9.3 Shared code
To avoid writing everything twice, the data layer is a small shared TypeScript package (`packages/shared`): Firebase setup, types, stock and billing functions, and permission checks. The Expo app and the web app both import it. Only the screens and the camera handling differ.

## 10. Billing, PDF and Printing

1. Staff press New bill, then scan products. Each scan adds a line, or raises the quantity of an existing line.
2. The app shows a running total, using prices only if the role may see them.
3. On Finish, one transaction removes the stock, writes the history entries, increments the bill number, and saves the bill.
4. The app builds a PDF from the bill using a simple HTML template. The shop name, bill number, date, lines, and total appear on it.
5. The PDF opens in the share and print dialog.

Printing options, from easiest to hardest:
- **System print dialog:** works on Android and iOS for normal and Wi-Fi printers. Start with this.
- **Bluetooth thermal printer on Android:** needs a native Bluetooth library and an EAS development or preview build, not Expo Go. Many 58 mm and 80 mm thermal printers accept ESC/POS commands. Pick a printer model first, then choose the library to match.
- **iOS:** use AirPrint or share the PDF, since the web app cannot use Bluetooth.

## 11. Hosting and Cost

| Part | Service | Cost |
| --- | --- | --- |
| Database, login, rules | Firebase Spark plan | Free within daily limits |
| Web app | Firebase Hosting (or Vercel/Amplify) | Free within limits |
| Android builds | EAS Build free plan | Free, with a monthly build limit |
| Android install | APK link or QR | Free |
| iOS | Web app on the home screen | Free |
| Barcode and QR libraries | Open source | Free |

## 12. Build Order

1. Foundation: Firebase project, Firestore, Authentication, shared TypeScript package, Security Rules skeleton.
2. Web admin: super admin login, workspace creation, team and roles, workspace QR.
3. Products: create and edit products, barcode generation, label printing.
4. Android app: workspace QR scan, login, scan screen, add and remove stock, history.
5. Sync testing: 10 devices, two or three phones on the same product, offline and reconnect.
6. Billing: bill screen, transaction, PDF, system printing.
7. iOS web app: scan, stock, bill screens in the browser, home screen install.
8. Thermal printing: pick a printer, add Bluetooth printing on Android.
9. Hardening: rule tests, low stock alerts, backups, export of data to a file.

## 13. Risks and Open Questions

- Firebase free-tier read and write limits during the busy season. Mitigation: narrow listeners, caching, and a daily usage check.
- Cloud Functions availability on the free plan for creating users. Fallback described in section 7.3.
- iPhone camera scanning quality in the browser. Test early with real labels.
- Which Bluetooth printer model the shop owns or will buy (deferred until owner decides).
- Whether GST or tax lines are needed on the bill (owner decided: no tax now, keep empty `tax` field for future).
- Whether negative stock should be allowed (configurable per workspace).

