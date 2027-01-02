import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

const PROJECT_ID = "himalaya-barcode-rules-test";
const RULES_PATH = path.resolve(process.cwd(), "firebase", "firestore.rules");

const WS_A = "ws-a";
const WS_B = "ws-b";

const UID_SUPER = "uid-super";
const UID_ADMIN = "uid-admin";
const UID_EMP_FULL = "uid-emp-full";
const UID_EMP_SCAN = "uid-emp-scan";
const UID_EMP_DISABLED = "uid-emp-disabled";
const UID_OTHER_WS = "uid-other-ws";

const PERMS_SUPER = [
  "scan_product",
  "view_price",
  "add_stock",
  "remove_stock",
  "create_bill",
  "view_own_history",
  "view_all_history",
  "edit_product",
  "manage_employees",
  "manage_admins",
];

const PERMS_ADMIN = PERMS_SUPER.filter((p) => p !== "manage_admins");

const PERMS_EMP_FULL = [
  "scan_product",
  "view_price",
  "add_stock",
  "remove_stock",
  "create_bill",
  "view_own_history",
];

const PERMS_EMP_SCAN = ["scan_product"];

let testEnv;

async function seedBaseData() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    await setDoc(doc(db, "workspaces", WS_A), {
      id: WS_A,
      name: "Shop A",
      prefix: "SHA",
      ownerId: UID_SUPER,
      joinCode: "JOIN-A",
      qrVersion: 1,
      allowNegativeStock: false,
      createdAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "workspaces", WS_B), {
      id: WS_B,
      name: "Shop B",
      prefix: "SHB",
      ownerId: UID_OTHER_WS,
      joinCode: "JOIN-B",
      qrVersion: 1,
      allowNegativeStock: false,
      createdAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "counters", WS_A), {
      workspaceId: WS_A,
      nextBillNumber: 1,
      nextBarcodeNumber: 2,
    });

    const users = [
      {
        id: UID_SUPER,
        workspaceId: null,
        displayName: "Platform Super Admin",
        loginId: "superadmin",
        roleId: "superAdmin",
        roleName: "Super Admin",
        permissions: PERMS_SUPER,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: UID_ADMIN,
        workspaceId: WS_A,
        displayName: "Manager",
        loginId: "manager",
        roleId: "admin",
        roleName: "Admin",
        permissions: PERMS_ADMIN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: UID_EMP_FULL,
        workspaceId: WS_A,
        displayName: "Cashier",
        loginId: "cashier",
        roleId: "employeeFull",
        roleName: "Employee (Full)",
        permissions: PERMS_EMP_FULL,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: UID_EMP_SCAN,
        workspaceId: WS_A,
        displayName: "Scanner",
        loginId: "scanner",
        roleId: "employeeScanOnly",
        roleName: "Employee (Scan Only)",
        permissions: PERMS_EMP_SCAN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: UID_EMP_DISABLED,
        workspaceId: WS_A,
        displayName: "Disabled",
        loginId: "disabled",
        roleId: "employeeFull",
        roleName: "Employee (Full)",
        permissions: PERMS_EMP_FULL,
        active: false,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      {
        id: UID_OTHER_WS,
        workspaceId: WS_B,
        displayName: "Other Admin",
        loginId: "other",
        roleId: "admin",
        roleName: "Admin",
        permissions: PERMS_ADMIN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
    ];

    for (const user of users) {
      await setDoc(doc(db, "users", user.id), user);
    }

    await setDoc(doc(db, "products", "prod-a1"), {
      id: "prod-a1",
      workspaceId: WS_A,
      name: "Widget A",
      stock: 10,
      unit: "pcs",
      barcode: "SHA-000001",
      archived: false,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "products", "prod-a1", "private", "pricing"), {
      workspaceId: WS_A,
      price: 250,
      updatedAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "products", "prod-b1"), {
      id: "prod-b1",
      workspaceId: WS_B,
      name: "Widget B",
      stock: 5,
      unit: "pcs",
      barcode: "SHB-000001",
      archived: false,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "products", "prod-b1", "private", "pricing"), {
      workspaceId: WS_B,
      price: 999,
      updatedAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "stockHistory", "hist-emp-1"), {
      id: "hist-emp-1",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_FULL,
      type: "add",
      amount: 10,
      stockBefore: 0,
      stockAfter: 10,
      createdAt: "2027-01-01T00:00:00.000Z",
    });

    await setDoc(doc(db, "stockHistory", "hist-admin-1"), {
      id: "hist-admin-1",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_ADMIN,
      type: "add",
      amount: 2,
      stockBefore: 8,
      stockAfter: 10,
      createdAt: "2027-01-01T01:00:00.000Z",
    });
  });
}

describe("Firestore Security Rules", () => {
  before(async () => {
    const hostPort = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
    const [host, portStr] = hostPort.split(":");
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: fs.readFileSync(RULES_PATH, "utf8"),
        host,
        port: Number(portStr),
      },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedBaseData();
  });

  it("denies signed-out users from reading or writing any collection", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, "workspaces", WS_A)));
    await assertFails(getDoc(doc(anonDb, "products", "prod-a1")));
    await assertFails(
      getDoc(doc(anonDb, "products", "prod-a1", "private", "pricing"))
    );
    await assertFails(
      setDoc(doc(anonDb, "workspaces", "ws-anon"), {
        id: "ws-anon",
        name: "Anon",
        prefix: "ANN",
        ownerId: "nobody",
        joinCode: "X",
        qrVersion: 1,
        allowNegativeStock: false,
      })
    );
  });

  it("enforces workspace isolation, custom claims, and blocks disabled users", async () => {
    // Super Admin with custom claim can access multiple workspaces
    const superDb = testEnv
      .authenticatedContext(UID_SUPER, { role: "superAdmin" })
      .firestore();
    await assertSucceeds(getDoc(doc(superDb, "workspaces", WS_A)));
    await assertSucceeds(getDoc(doc(superDb, "workspaces", WS_B)));
    await assertSucceeds(getDoc(doc(superDb, "products", "prod-b1")));

    // Admin in Workspace B (with custom claims) is blocked from Workspace A
    const otherDb = testEnv
      .authenticatedContext(UID_OTHER_WS, { role: "admin", workspaceId: WS_B })
      .firestore();
    await assertFails(getDoc(doc(otherDb, "workspaces", WS_A)));
    await assertFails(getDoc(doc(otherDb, "products", "prod-a1")));
    await assertFails(
      getDoc(doc(otherDb, "products", "prod-a1", "private", "pricing"))
    );
    await assertFails(getDoc(doc(otherDb, "stockHistory", "hist-emp-1")));

    // Employee blocked from admin actions (creating users, editing products)
    const empDb = testEnv
      .authenticatedContext(UID_EMP_FULL, {
        role: "employeeFull",
        workspaceId: WS_A,
      })
      .firestore();
    await assertFails(
      setDoc(doc(empDb, "users", "uid-emp-rogue"), {
        id: "uid-emp-rogue",
        workspaceId: WS_A,
        displayName: "Rogue",
        loginId: "rogue2",
        roleId: "employeeScanOnly",
        roleName: "Employee (Scan Only)",
        permissions: PERMS_EMP_SCAN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // Disabled user is blocked even with valid claims
    const disabledDb = testEnv
      .authenticatedContext(UID_EMP_DISABLED, {
        role: "employeeFull",
        workspaceId: WS_A,
      })
      .firestore();
    await assertFails(getDoc(doc(disabledDb, "products", "prod-a1")));
    await assertFails(
      getDoc(doc(disabledDb, "products", "prod-a1", "private", "pricing"))
    );
  });

  it("allows only superAdmin with custom claim to create workspaces and blocks public setup", async () => {
    const superDb = testEnv
      .authenticatedContext(UID_SUPER, { role: "superAdmin" })
      .firestore();

    const batch = writeBatch(superDb);
    batch.set(doc(superDb, "workspaces", "ws-new"), {
      id: "ws-new",
      name: "Himalaya",
      prefix: "HIM",
      ownerId: UID_SUPER,
      joinCode: "HIM-0001",
      qrVersion: 1,
      allowNegativeStock: false,
      createdAt: "2027-01-01T00:00:00.000Z",
    });
    batch.set(doc(superDb, "counters", "ws-new"), {
      workspaceId: "ws-new",
      nextBillNumber: 1,
      nextBarcodeNumber: 1,
    });
    await assertSucceeds(batch.commit());

    // Public/non-superAdmin user cannot create a workspace or bootstrap superAdmin
    const freshUid = "uid-fresh-rogue";
    const freshDb = testEnv.authenticatedContext(freshUid).firestore();
    await assertFails(
      setDoc(doc(freshDb, "workspaces", "ws-rogue"), {
        id: "ws-rogue",
        name: "Rogue Shop",
        prefix: "ROG",
        ownerId: freshUid,
        joinCode: "ROG1",
        qrVersion: 1,
        allowNegativeStock: false,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );

    const adminDb = testEnv
      .authenticatedContext(UID_ADMIN, { role: "admin", workspaceId: WS_A })
      .firestore();
    await assertFails(
      setDoc(doc(adminDb, "workspaces", "ws-admin-created"), {
        id: "ws-admin-created",
        name: "Admin Shop",
        prefix: "ADM",
        ownerId: UID_ADMIN,
        joinCode: "ADM1",
        qrVersion: 1,
        allowNegativeStock: false,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );
  });

  it("enforces team hierarchy: superAdmin creates admins, admin creates employees only", async () => {
    const superDb = testEnv
      .authenticatedContext(UID_SUPER, { role: "superAdmin" })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext(UID_ADMIN, { role: "admin", workspaceId: WS_A })
      .firestore();
    const empDb = testEnv
      .authenticatedContext(UID_EMP_FULL, {
        role: "employeeFull",
        workspaceId: WS_A,
      })
      .firestore();

    await assertSucceeds(
      setDoc(doc(superDb, "users", "uid-admin-2"), {
        id: "uid-admin-2",
        workspaceId: WS_A,
        displayName: "Admin 2",
        loginId: "admin2",
        roleId: "admin",
        roleName: "Admin",
        permissions: PERMS_ADMIN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, "users", "uid-emp-new"), {
        id: "uid-emp-new",
        workspaceId: WS_A,
        displayName: "New Emp",
        loginId: "newemp",
        roleId: "employeeScanOnly",
        roleName: "Employee (Scan Only)",
        permissions: PERMS_EMP_SCAN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // Admin cannot create an admin or superAdmin
    await assertFails(
      setDoc(doc(adminDb, "users", "uid-admin-3"), {
        id: "uid-admin-3",
        workspaceId: WS_A,
        displayName: "Rogue Admin",
        loginId: "admin3",
        roleId: "admin",
        roleName: "Admin",
        permissions: PERMS_ADMIN,
        active: true,
        createdAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // Employee cannot escalate their own permissions
    await assertFails(
      updateDoc(doc(empDb, "users", UID_EMP_FULL), {
        permissions: PERMS_SUPER,
      })
    );
  });

  it("hides private pricing from employees without view_price permission", async () => {
    const scanOnlyDb = testEnv.authenticatedContext(UID_EMP_SCAN).firestore();
    const empFullDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();

    // Scan-only employee can read product and query by barcode
    const prodSnap = await assertSucceeds(
      getDoc(doc(scanOnlyDb, "products", "prod-a1"))
    );
    assert.equal(prodSnap.data().name, "Widget A");
    assert.equal("price" in prodSnap.data(), false);

    const barcodeQuery = query(
      collection(scanOnlyDb, "products"),
      where("workspaceId", "==", WS_A),
      where("barcode", "==", "SHA-000001")
    );
    const qSnap = await assertSucceeds(getDocs(barcodeQuery));
    assert.equal(qSnap.size, 1);

    // Scan-only employee CANNOT read private pricing subdocument
    await assertFails(
      getDoc(doc(scanOnlyDb, "products", "prod-a1", "private", "pricing"))
    );

    // Employee with view_price CAN read private pricing
    const priceSnap = await assertSucceeds(
      getDoc(doc(empFullDb, "products", "prod-a1", "private", "pricing"))
    );
    assert.equal(priceSnap.data().price, 250);
  });

  it("allows admins to create/edit products and pricing, and denies employees", async () => {
    const adminDb = testEnv.authenticatedContext(UID_ADMIN).firestore();
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();

    const batch = writeBatch(adminDb);
    batch.set(doc(adminDb, "products", "prod-a2"), {
      id: "prod-a2",
      workspaceId: WS_A,
      name: "Widget A2",
      stock: 0,
      unit: "pcs",
      barcode: "SHA-000002",
      archived: false,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });
    batch.set(doc(adminDb, "products", "prod-a2", "private", "pricing"), {
      workspaceId: WS_A,
      price: 120,
      updatedAt: "2027-01-01T00:00:00.000Z",
    });
    await assertSucceeds(batch.commit());

    // Cannot embed price directly on product document
    await assertFails(
      setDoc(doc(adminDb, "products", "prod-bad"), {
        id: "prod-bad",
        workspaceId: WS_A,
        name: "Bad",
        stock: 0,
        unit: "pcs",
        barcode: "SHA-000099",
        price: 50,
        archived: false,
        createdAt: "2027-01-01T00:00:00.000Z",
        updatedAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // Barcode cannot be modified once created
    await assertFails(
      updateDoc(doc(adminDb, "products", "prod-a1"), {
        barcode: "SHA-CHANGED",
      })
    );

    // Employee cannot create or edit products or pricing
    await assertFails(
      updateDoc(doc(empDb, "products", "prod-a1"), {
        name: "Tampered",
      })
    );
    await assertFails(
      updateDoc(doc(empDb, "products", "prod-a1", "private", "pricing"), {
        price: 1,
      })
    );
  });

  it("requires atomic stockHistory on stock changes, enforces amounts, and blocks negative stock unless allowed", async () => {
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();
    const scanDb = testEnv.authenticatedContext(UID_EMP_SCAN).firestore();
    const superDb = testEnv
      .authenticatedContext(UID_SUPER, { role: "superAdmin" })
      .firestore();

    // Allowed: atomic increment + stockHistory entry
    const addBatch = writeBatch(empDb);
    const addHistId = "hist-add-1";
    addBatch.update(doc(empDb, "products", "prod-a1"), {
      stock: increment(5),
      lastHistoryId: addHistId,
      updatedAt: "2027-01-01T02:00:00.000Z",
    });
    addBatch.set(doc(empDb, "stockHistory", addHistId), {
      id: addHistId,
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_FULL,
      type: "add",
      amount: 5,
      stockBefore: 10,
      stockAfter: 15,
      createdAt: "2027-01-01T02:00:00.000Z",
    });
    await assertSucceeds(addBatch.commit());

    // Denied: updating stock directly without matching stockHistory
    await assertFails(
      updateDoc(doc(empDb, "products", "prod-a1"), {
        stock: increment(5),
        updatedAt: "2027-01-01T02:01:00.000Z",
      })
    );

    // Denied: scan-only user cannot add stock even with history
    const deniedScanBatch = writeBatch(scanDb);
    deniedScanBatch.update(doc(scanDb, "products", "prod-a1"), {
      stock: increment(1),
      lastHistoryId: "hist-scan-deny",
      updatedAt: "2027-01-01T02:02:00.000Z",
    });
    deniedScanBatch.set(doc(scanDb, "stockHistory", "hist-scan-deny"), {
      id: "hist-scan-deny",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_SCAN,
      type: "add",
      amount: 1,
      stockBefore: 15,
      stockAfter: 16,
      createdAt: "2027-01-01T02:02:00.000Z",
    });
    await assertFails(deniedScanBatch.commit());

    // Denied: excessive stock change above max allowed amount (100000)
    const hugeBatch = writeBatch(empDb);
    hugeBatch.update(doc(empDb, "products", "prod-a1"), {
      stock: increment(100001),
      lastHistoryId: "hist-huge",
      updatedAt: "2027-01-01T02:03:00.000Z",
    });
    hugeBatch.set(doc(empDb, "stockHistory", "hist-huge"), {
      id: "hist-huge",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_FULL,
      type: "add",
      amount: 100001,
      stockBefore: 15,
      stockAfter: 100016,
      createdAt: "2027-01-01T02:03:00.000Z",
    });
    await assertFails(hugeBatch.commit());

    // Denied: removing more than current stock (15 - 20 = -5) when allowNegativeStock is false
    const negBatch = writeBatch(empDb);
    negBatch.update(doc(empDb, "products", "prod-a1"), {
      stock: increment(-20),
      lastHistoryId: "hist-neg-deny",
      updatedAt: "2027-01-01T02:04:00.000Z",
    });
    negBatch.set(doc(empDb, "stockHistory", "hist-neg-deny"), {
      id: "hist-neg-deny",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_FULL,
      type: "remove",
      amount: 20,
      stockBefore: 15,
      stockAfter: -5,
      createdAt: "2027-01-01T02:04:00.000Z",
    });
    await assertFails(negBatch.commit());

    // Allowed: superAdmin enables allowNegativeStock, then negative removal succeeds
    await assertSucceeds(
      updateDoc(doc(superDb, "workspaces", WS_A), {
        allowNegativeStock: true,
      })
    );
    const negAllowedBatch = writeBatch(empDb);
    negAllowedBatch.update(doc(empDb, "products", "prod-a1"), {
      stock: increment(-20),
      lastHistoryId: "hist-neg-allow",
      updatedAt: "2027-01-01T02:05:00.000Z",
    });
    negAllowedBatch.set(doc(empDb, "stockHistory", "hist-neg-allow"), {
      id: "hist-neg-allow",
      workspaceId: WS_A,
      productId: "prod-a1",
      userId: UID_EMP_FULL,
      type: "remove",
      amount: 20,
      stockBefore: 15,
      stockAfter: -5,
      createdAt: "2027-01-01T02:05:00.000Z",
    });
    await assertSucceeds(negAllowedBatch.commit());
  });

  it("enforces create-only stockHistory and role-scoped history reads", async () => {
    const superDb = testEnv
      .authenticatedContext(UID_SUPER, { role: "superAdmin" })
      .firestore();
    const adminDb = testEnv.authenticatedContext(UID_ADMIN).firestore();
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();
    const scanDb = testEnv.authenticatedContext(UID_EMP_SCAN).firestore();

    // Employee can read own history, denied reading admin's history
    await assertSucceeds(getDoc(doc(empDb, "stockHistory", "hist-emp-1")));
    await assertFails(getDoc(doc(empDb, "stockHistory", "hist-admin-1")));

    // Admin can read all workspace history
    await assertSucceeds(getDoc(doc(adminDb, "stockHistory", "hist-emp-1")));

    // Scan-only cannot read history
    await assertFails(getDoc(doc(scanDb, "stockHistory", "hist-emp-1")));

    // Orphan stockHistory creation without product update is denied
    await assertFails(
      setDoc(doc(superDb, "stockHistory", "hist-orphan"), {
        id: "hist-orphan",
        workspaceId: WS_A,
        productId: "prod-a1",
        userId: UID_SUPER,
        type: "add",
        amount: 1,
        stockBefore: 10,
        stockAfter: 11,
        createdAt: "2027-01-01T03:00:00.000Z",
      })
    );

    // Even superAdmin cannot update or delete stockHistory
    await assertFails(
      updateDoc(doc(superDb, "stockHistory", "hist-emp-1"), { amount: 99 })
    );
    await assertFails(deleteDoc(doc(superDb, "stockHistory", "hist-emp-1")));
  });

  it("allows transactional billing with counter increment and denies tampering or unauthorized billing", async () => {
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();
    const scanDb = testEnv.authenticatedContext(UID_EMP_SCAN).firestore();

    // Allowed: create bill + subtract stock + create history + increment bill counter in one transaction
    await assertSucceeds(
      runTransaction(empDb, async (tx) => {
        const prodRef = doc(empDb, "products", "prod-a1");
        const counterRef = doc(empDb, "counters", WS_A);
        const prodSnap = await tx.get(prodRef);
        const counterSnap = await tx.get(counterRef);

        const billId = "bill-1";
        const histId = "hist-bill-1";
        const currentStock = prodSnap.data().stock;
        const billNum = counterSnap.data().nextBillNumber;

        tx.update(prodRef, {
          stock: currentStock - 2,
          lastHistoryId: histId,
          updatedAt: "2027-01-01T04:00:00.000Z",
        });
        tx.set(doc(empDb, "stockHistory", histId), {
          id: histId,
          workspaceId: WS_A,
          productId: "prod-a1",
          userId: UID_EMP_FULL,
          type: "bill",
          amount: 2,
          stockBefore: currentStock,
          stockAfter: currentStock - 2,
          billId,
          createdAt: "2027-01-01T04:00:00.000Z",
        });
        tx.set(doc(empDb, "bills", billId), {
          id: billId,
          workspaceId: WS_A,
          billNumber: billNum,
          createdBy: UID_EMP_FULL,
          createdAt: "2027-01-01T04:00:00.000Z",
          customerName: null,
          lines: [
            {
              productId: "prod-a1",
              name: "Widget A",
              price: 250,
              quantity: 2,
            },
          ],
          tax: 0,
          total: 500,
        });
        tx.update(counterRef, {
          nextBillNumber: billNum + 1,
        });
      })
    );

    // Denied: bill cannot be updated or deleted once saved
    await assertFails(
      updateDoc(doc(empDb, "bills", "bill-1"), { total: 0 })
    );
    await assertFails(deleteDoc(doc(empDb, "bills", "bill-1")));

    // Denied: counter cannot jump by +2
    await assertFails(
      updateDoc(doc(empDb, "counters", WS_A), { nextBillNumber: 4 })
    );

    // Denied: scan-only employee cannot create bills or read bills
    await assertFails(getDoc(doc(scanDb, "bills", "bill-1")));
  });

  // Same write shape as createBillTransaction: one unit of each product.
  function writeBill(db, billId, billNumber, productIds, stock) {
    const now = "2027-01-01T05:00:00.000Z";
    const batch = writeBatch(db);
    for (const productId of productIds) {
      const histId = `${billId}_${productId}`;
      batch.update(doc(db, "products", productId), {
        stock: stock - 1,
        lastHistoryId: histId,
        lastBillId: billId,
        updatedAt: now,
      });
      batch.set(doc(db, "stockHistory", histId), {
        id: histId,
        workspaceId: WS_A,
        productId,
        userId: UID_EMP_FULL,
        type: "bill",
        amount: 1,
        stockBefore: stock,
        stockAfter: stock - 1,
        billId,
        createdAt: now,
      });
    }
    batch.set(doc(db, "bills", billId), {
      id: billId,
      workspaceId: WS_A,
      billNumber,
      createdBy: UID_EMP_FULL,
      createdAt: now,
      customerName: null,
      lines: productIds.map((productId) => ({ productId, name: "Item", price: 1, quantity: 1 })),
      quantities: Object.fromEntries(productIds.map((id) => [id, 1])),
      tax: 0,
      total: productIds.length,
    });
    batch.update(doc(db, "counters", WS_A), { nextBillNumber: billNumber + 1 });
    return batch.commit();
  }

  async function seedBulkProducts(ids) {
    let startBill;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      startBill = (await getDoc(doc(db, "counters", WS_A))).data().nextBillNumber;
      for (const id of ids) {
        await setDoc(doc(db, "products", id), {
          id,
          workspaceId: WS_A,
          name: id,
          stock: 10,
          unit: "pcs",
          barcode: id,
          archived: false,
        });
      }
    });
    return startBill;
  }

  it("saves a 100-line bill and refuses to reuse it for another deduction", async () => {
    const ids = Array.from({ length: 100 }, (_, i) => `bulk${i}`);
    const startBill = await seedBulkProducts(ids);
    // The most expensive case for the rules: a module is switched off.
    await testEnv.withSecurityRulesDisabled((context) =>
      updateDoc(doc(context.firestore(), "workspaces", WS_A), {
        enabled: true,
        disabledModules: ["backups"],
      })
    );
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();

    await assertSucceeds(writeBill(empDb, "billbig", startBill, ids, 10));
    await assertSucceeds(writeBill(empDb, "billnext", startBill + 1, ["bulk0"], 9));

    // Denied: pointing the product back at an existing bill to move stock again
    await assertFails(
      updateDoc(doc(empDb, "products", "bulk0"), {
        stock: 7,
        lastHistoryId: "billbig_bulk0",
        lastBillId: "billbig",
        updatedAt: "2027-01-01T06:00:00.000Z",
      })
    );
  });

  it("refuses bills from, and hides bills from, users without view_price", async () => {
    const startBill = await seedBulkProducts(["noprice"]);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "users", UID_EMP_FULL), {
        permissions: ["scan_product", "create_bill"],
      });
    });
    const empDb = testEnv.authenticatedContext(UID_EMP_FULL).firestore();

    await assertFails(writeBill(empDb, "billnoprice", startBill, ["noprice"], 10));
    await assertFails(getDoc(doc(empDb, "bills", "billbig")));
  });
});

describe("Split permissions, switches and member limits", () => {
  before(async () => {
    const hostPort = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
    const [host, portStr] = hostPort.split(":");
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: fs.readFileSync(RULES_PATH, "utf8"),
        host,
        port: Number(portStr),
      },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedBaseData();
  });

  const admin = (fn) => testEnv.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
  const as = (uid) =>
    testEnv
      .authenticatedContext(uid, uid === UID_SUPER ? { role: "superAdmin" } : {})
      .firestore();
  const grant = (permissions) =>
    admin((db) =>
      updateDoc(doc(db, "users", UID_EMP_FULL), { permissions, permsVersion: 2 })
    );
  const price = (db) => doc(db, "products", "prod-a1", "private", "pricing");
  const newPrice = { workspaceId: WS_A, price: 300, updatedAt: "2027-01-02T00:00:00.000Z" };
  const product = (db) => doc(db, "products", "prod-a1");

  it("separates seeing a price from changing it", async () => {
    await grant(["scan_product"]);
    await assertFails(getDoc(price(as(UID_EMP_FULL))));

    await grant(["scan_product", "view_price"]);
    await assertSucceeds(getDoc(price(as(UID_EMP_FULL))));
    await assertFails(setDoc(price(as(UID_EMP_FULL)), newPrice));

    await grant(["scan_product", "view_price", "edit_price"]);
    await assertSucceeds(setDoc(price(as(UID_EMP_FULL)), newPrice));
    await assertFails(updateDoc(product(as(UID_EMP_FULL)), { name: "Renamed" }));
  });

  it("separates editing a product from deleting it", async () => {
    await grant(["scan_product", "edit_product"]);
    await assertSucceeds(updateDoc(product(as(UID_EMP_FULL)), { name: "Renamed" }));
    await assertFails(updateDoc(product(as(UID_EMP_FULL)), { archived: true }));

    await grant(["scan_product", "delete_product"]);
    await assertSucceeds(updateDoc(product(as(UID_EMP_FULL)), { archived: true }));
    await assertFails(updateDoc(product(as(UID_EMP_FULL)), { name: "Again" }));
  });

  it("blocks a switched-off module and a disabled workspace", async () => {
    const history = (db) => doc(db, "stockHistory", "hist-admin-1");
    await assertSucceeds(getDoc(history(as(UID_ADMIN))));

    await assertSucceeds(
      updateDoc(doc(as(UID_SUPER), "workspaces", WS_A), { disabledModules: ["history"] })
    );
    await assertFails(getDoc(history(as(UID_ADMIN))));

    await assertSucceeds(
      updateDoc(doc(as(UID_SUPER), "workspaces", WS_A), { enabled: false })
    );
    await assertFails(getDoc(product(as(UID_ADMIN))));
    await assertSucceeds(getDoc(doc(as(UID_ADMIN), "workspaces", WS_A)));
    await assertFails(updateDoc(doc(as(UID_ADMIN), "workspaces", WS_A), { enabled: true }));
  });

  it("enforces the employee limit through the seat count", async () => {
    await admin(async (db) => {
      await updateDoc(doc(db, "workspaces", WS_A), { maxEmployees: 3 });
      await setDoc(doc(db, "seats", WS_A), {
        workspaceId: WS_A,
        admins: 1,
        employees: 2,
        rev: 0,
        lastUserId: "",
      });
    });
    const member = (uid, seatRev) => ({
      id: uid,
      workspaceId: WS_A,
      displayName: uid,
      loginId: uid,
      roleId: "employeeScanOnly",
      roleName: "Employee (Scan Only)",
      permissions: ["scan_product"],
      permsVersion: 2,
      active: true,
      seatRev,
      createdAt: "2027-01-02T00:00:00.000Z",
    });
    const add = (uid, rev, employees) => {
      const db = as(UID_ADMIN);
      const batch = writeBatch(db);
      batch.set(doc(db, "users", uid), member(uid, rev));
      batch.set(doc(db, "seats", WS_A), {
        workspaceId: WS_A,
        admins: 1,
        employees,
        rev,
        lastUserId: uid,
      });
      return batch.commit();
    };

    await assertFails(setDoc(doc(as(UID_ADMIN), "users", "no-count"), member("no-count", 1)));
    await assertFails(add("wrong-count", 1, 2));
    await assertSucceeds(add("third", 1, 3));
    await assertFails(add("fourth", 2, 4));
    // The count cannot be lowered without disabling somebody.
    await assertFails(
      updateDoc(doc(as(UID_ADMIN), "seats", WS_A), { employees: 2, rev: 2 })
    );
  });
});
