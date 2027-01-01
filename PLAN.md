# PLAN.md: rules for the coding agent

Read this file at the start of every task and obey it. If a rule here conflicts with a request, stop and ask.

## Project

Inventory and billing system for a shop. Web app (Next.js), Android app (Expo React Native), iPhone via the web app as a PWA. Backend is Firebase only: Authentication, Firestore, Security Rules, optional Cloud Functions in Node.js. Everything must run on free tiers. See `docs/technical-plan.md` for the full design.

## Hard rules

1. Work on one step at a time, in order, from the Steps list below. Never skip ahead.
2. Before starting a step, say which step it is and what files it will touch. After finishing, run the step's check and report the result.
3. Do not add paid services, paid libraries, or new frameworks that are not in `docs/technical-plan.md`. If something is needed, ask first.
4. Use TypeScript everywhere. Keep shared code (types, Firebase setup, stock and billing logic, permission checks) in `packages/shared` and import it from both apps.
5. Every stock change goes through the single Stock function in `packages/shared`. It uses Firestore increment or a transaction, never writes a new total, and always writes a `stockHistory` entry in the same operation.
6. Never trust the client. Roles and prices are enforced in `firestore.rules`. Prices live in a separate private document so roles without price permission cannot read them.
7. Every document carries `workspaceId`, and rules only allow access inside the user's own workspace.
8. Never hard-code secrets. Firebase config goes in environment files that are listed in `.gitignore`. Never commit service account keys.
9. Do not delete or rewrite files outside the current step without asking.
10. Keep the app working after every step. If a check fails, fix it before moving on.
11. Write short comments where logic is not obvious. Keep screens small and split into components.
12. If the plan is unclear or a free-tier limit might be hit, stop and ask instead of guessing.
13. The owner starts with no Firebase account, no Expo account, and no iPhone linked to Expo. Whenever a step needs an account, a login, a CLI install, a dependency, or a device link, walk the owner through that setup in that same step, one small action at a time, and wait for confirmation before continuing. Do not postpone setup to a later step.
14. Owner decisions: no GST or tax on bills for now, but keep a tax field in the bill data so it can be added later. The app language is English only, but put every screen text in one translations file so Gujarati can be added later. Printer is not decided and not needed now: build PDF and the system print dialog first, and add Bluetooth thermal printing only when the owner names a printer model.
15. The shop has thousands of products. Never load the whole product list into a real-time listener. Look up a scanned product by its barcode only, show lists in pages of about 25 to 50, search by name prefix, and listen only to the products on screen. Check Firestore read counts against the free tier after Steps 10, 12 and 13.
16. Test your own work before reporting. After building a step, run the app, the build, type checks, lint, and the emulator and rule tests, and try the feature yourself where possible. Fix every failure and repeat until everything passes. Report to the owner only when the step is complete and tested. The report must list what was built, which files changed, which checks were run with their results, and what the owner must check by hand on a real phone. Never claim something works unless it was actually run. If something could not be tested, say so clearly.

## Folder layout

- `apps/web`: Next.js app
- `apps/mobile`: Expo app
- `packages/shared`: types, Firebase setup, stock, billing, permissions
- `firebase`: `firestore.rules`, `firestore.indexes.json`, `functions`
- `docs`: `technical-plan.md`

## Steps (tick when done and checked)

- [x] Step 1: Accounts and tools
- [x] Step 2: Repository and folder setup
- [x] Step 3: Firebase project and shared package
- [x] Step 4: Security Rules and emulator tests
- [x] Step 5: Web app login and workspace
- [x] Step 6: Team, roles and permissions in web
- [x] Step 7: Products and barcode generation
- [x] Step 8: Workspace QR
- [x] Step 9: Android app login and QR join
- [x] Step 10: Scan screen and stock changes
- [x] Step 11: History screens
- [x] Step 12: Sync test with many devices
- [x] Step 13: Billing and PDF
- [x] Step 14: iPhone web app (PWA)
- [x] Step 15: Printer support (System Print/PDF + 58mm/80mm layouts; Bluetooth ESC/POS deferred until model chosen)
- [ ] Step 16: Hardening, backups and release

> **Change Note (Login, Multi-Workspace & UI Update):** Public `/setup` and Workspace QR login requirements were removed. Super Admin is now seeded once via `firebase/scripts/seed-super-admin.js` (with custom claims and `.env` credentials); login on web and mobile requires only a globally unique User ID (`<loginId>@inventory.local`) and password; Super Admin routes to Workspace Management to create/rename/open workspaces with auto-generated internal IDs while admins/employees go straight into their workspace; branding uses a single neutral `APP_NAME` constant in `packages/shared/src/config.ts`; and screens were updated to a 360px mobile-first layout.

---

## Build Guide (Step Details & Checks)

### Step 1: Accounts and tools
Goal: everything needed is installed and signed in.
- Install Node.js LTS, Git, and VS Code or Antigravity.
- Create free accounts: Google (for Firebase), Expo, GitHub, and Vercel (or use Firebase Hosting).
- Install the CLIs: `firebase-tools` and `eas-cli`.
- Install Expo Go or plan to use an Android device for preview builds.
Check: `node`, `git`, `firebase` and `eas` version commands all print a version, and `firebase login` and `eas login` succeed.

### Step 2: Repository and folder setup
Goal: one repository with the agreed folder layout.
- Create a Git repository and a monorepo with `apps/web`, `apps/mobile`, `packages/shared`, `firebase` and `docs`.
- Use npm or pnpm workspaces so both apps can import `packages/shared`.
- Add `PLAN.md` at the root and the Technical Plan at `docs/technical-plan.md`.
- Add `.gitignore` for `node_modules`, env files and build output.
- Create the Next.js app in `apps/web` and the Expo app in `apps/mobile`, both with TypeScript.
Check: the web app starts in the browser, the Expo app starts, and both can import a test function from `packages/shared`.

### Step 3: Firebase project and shared package
Goal: the backend exists and the shared code can talk to it.
- Create a Firebase project on the free Spark plan.
- Turn on Authentication with email and password, and create the Firestore database.
- Register a web app in Firebase and place the config in environment files for web and mobile.
- In `packages/shared` add the Firebase setup, the TypeScript types for `Workspace`, `User`, `Role`, `Product`, `StockHistory` and `Bill`, and the permission list from the Technical Plan.
- Set up the Firebase emulators for Auth and Firestore for local work.
Check: both apps connect to the emulator, and a test write and read of a Workspace document works.

### Step 4: Security Rules and emulator tests
Goal: the database is safe before any screen exists.
- Write `firestore.rules` for: signed-in users only, workspace isolation, role permissions, prices in a private subdocument, stock only changed by allowed amounts, no negative stock unless allowed, history entries create-only.
- Write emulator tests for each rule with at least one allowed and one denied case.
- Add `firestore.indexes.json` for barcode lookup and history queries.
Check: all rule tests pass, and a test proves that an employee without price permission cannot read a price.

### Step 5: Web app login and workspace
Goal: the super admin can sign in and create a workspace.
- Build the login page using Firebase Authentication. The user ID is turned into an internal email such as `userid@workspace.local`.
- Build first-time setup: the first account becomes the super admin and creates the workspace, for example `XYZ`.
- Load the user profile after login and keep the role in app state.
- Add a protected layout so signed-out users are sent to login.
Check: a new super admin can sign up, create a workspace, sign out, and sign in again, and the Firestore documents appear with the right `workspaceId`.

### Step 6: Team, roles and permissions in web
Goal: the super admin can add admins and employees with roles.
- Build the Team page: list users, add user (user ID, password, role), disable user, reset password.
- Create users through a Cloud Function in Node.js using the Admin SDK. If Cloud Functions are not available on the free plan, use the secondary Firebase app fallback described in the Technical Plan, section 7.3.
- Build the Roles page: the four starting roles and custom roles made from the permission list.
- Add a shared `can(user, permission)` helper in `packages/shared` and use it to show or hide screens.
Check: an employee created here can sign in, sees only what the role allows, and the rule tests still pass.

### Step 7: Products and barcode generation
Goal: admins can manage products and print barcode labels.
- Build the Products page: list, search, create, edit, archive. Price goes in the private pricing document.
- Generate a unique barcode value per product, for example the workspace prefix plus a running number, using a counter in a transaction. Never reuse a value.
- Draw Code 128 barcodes with JsBarcode and add a printable label sheet with the product name under each barcode.
- Reject duplicate barcode values.
Check: creating 20 products gives 20 different barcodes, a printed label scans correctly with a phone, and a duplicate is refused.

### Step 8: Workspace QR
Goal: a phone can join the workspace by scanning one QR.
- Add a Workspace QR page in the web app using the `qrcode` library. The QR holds the workspace ID and a version number only, never a password.
- Add Regenerate QR, which bumps the version so old QR codes stop working.
Check: the QR displays, and regenerating it changes its content.

### Step 9: Android app login and QR join
Goal: the Android app joins a workspace and signs in.
- First screen: scan the Workspace QR with `expo-camera` and store the workspace ID on the device.
- Second screen: user ID and password login.
- After login, load the role and build the tab navigation from the permissions.
- Add a sign-out and change-workspace option.
Check: on a real Android phone, scan the QR, log in as an employee, and see only the allowed screens.

### Step 10: Scan screen and stock changes
Goal: scan a product, see details, and add or remove stock.
- Build the Scan screen with the camera for Code 128 and QR, with a one-second pause after each scan.
- Look up the product by barcode and workspace. Show name, current stock, and price only if allowed.
- Add the Add stock and Remove stock actions. Both call the Stock function from `packages/shared`, which uses increment or a transaction and writes the history entry.
- Show Product not found for unknown barcodes, with a Create product button for admins.
- Show an offline badge when the connection drops.
Check: scanning a printed label updates stock, a history entry is written with before and after values, and removing more than the stock is refused.

### Step 11: History screens
Goal: every change can be reviewed.
- Build History in web and mobile with filters by product, user, and date.
- Admins see all entries. Employees see their own if the role allows.
- Add a CSV export in the web app.
Check: entries from Step 10 appear correctly, filters work, and the export opens in a spreadsheet.

### Step 12: Sync test with many devices
Goal: prove that stock stays correct with many devices at once.
- Test with at least 3 devices on the same product at the same time, adding and removing quickly.
- Test offline: turn on airplane mode, change stock, reconnect, and confirm the totals merge correctly.
- Check Firestore usage in the Firebase console and compare with the free tier limits.
- Reduce reads if needed: narrow listeners, limit list sizes, and cache.
Check: after 50 mixed changes from 3 devices, the stock equals the sum of the history entries, and daily reads stay well under the free limit.

### Step 13: Billing and PDF
Goal: create bills from scans and produce a PDF.
- Build the New bill screen: scan adds lines, quantity can change, total is shown if the role allows prices.
- On Finish, run one transaction that checks stock, subtracts it for every line, writes the history entries, takes the next bill number, and saves the bill.
- Build the PDF from an HTML template with shop name, bill number, date, lines, and total, using `expo-print` on mobile and browser print on web.
- Add a Bills list with reopen and reprint.
Check: a bill with 3 products reduces all 3 stocks, shows in history, prints as a PDF, and a bill with one out-of-stock line saves nothing.

### Step 14: iPhone web app (PWA)
Goal: the four iPhones can scan, change stock and bill through the web app.
- Make the web app responsive and add a web app manifest and icons so it installs from Safari with Add to Home Screen.
- Add the browser scanner using `html5-qrcode` or ZXing with the rear camera.
- Reuse the same shared logic for stock and billing.
- Deploy the web app to Vercel or Firebase Hosting over HTTPS.
- Share the bill PDF through the iPhone share sheet or print with AirPrint.
Check: on a real iPhone, install to the home screen, scan a printed label, change stock, and see the change on an Android phone within a few seconds.

### Step 15: Printer support
Goal: bills print on the shop’s printer.
- First confirm the printer model. Start with the system print dialog, which already works from Step 13.
- For a Bluetooth thermal printer on Android, add a Bluetooth library that supports ESC/POS and build with an EAS preview or development build, because Expo Go cannot use it.
- Add a receipt layout for the paper width, 58 mm or 80 mm.
- Keep the PDF option as a fallback.
Check: a bill prints on the real printer from an Android phone, and the PDF still works if the printer is off.

### Step 16: Hardening, backups and release
Goal: safe to use in the shop every day.
- Re-run all rule tests and fix any gaps. Confirm no keys are committed.
- Add low stock warnings and an Export all data option.
- Set a regular manual backup of Firestore data, since the free plan has no automatic backup.
- Build the Android release APK with EAS Build, put the download link and QR on the web app, and give it to staff.
- Deploy the final web app. Write a one-page staff guide: join with QR, log in, scan, add or remove stock, bill.
- Tick every step in `PLAN.md`.
Check: a new employee, using only the staff guide, installs the app, joins the workspace, logs in, scans, and bills without help.

