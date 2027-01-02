import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import ts from "typescript";

const require = Module.createRequire(import.meta.url);
const { getApps: getAdminApps, initializeApp: initAdminApp } = require("firebase-admin/app");
const { getAuth: getAdminAuth } = require("firebase-admin/auth");
const { getFirestore: getAdminFirestore } = require("firebase-admin/firestore");
const { deleteApp, initializeApp } = require("firebase/app");
const { connectAuthEmulator, getAuth } = require("firebase/auth");
const {
  collection,
  connectFirestoreEmulator,
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  getFirestore,
  query,
  waitForPendingWrites,
  where,
} = require("firebase/firestore");

const repoRoot = process.cwd();
const outDir = path.join(repoRoot, ".tmp-sync-test");

function loadSharedCompiled() {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const sharedDir = path.join(repoRoot, "packages", "shared", "src");
  for (const file of fs.readdirSync(sharedDir)) {
    if (!file.endsWith(".ts")) continue;
    const src = fs.readFileSync(path.join(sharedDir, file), "utf8");
    const result = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: file,
    });
    fs.writeFileSync(
      path.join(outDir, file.replace(/\.ts$/, ".cjs")),
      result.outputText.replace(/require\("\.\/([^"]+)"\)/g, 'require("./$1.cjs")'),
      "utf8"
    );
  }
  return require(path.join(outDir, "index.cjs"));
}

function createDeviceClients(deviceName, projectId) {
  const config = {
    apiKey: "demo-api-key",
    authDomain: `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: `${projectId}.appspot.com`,
    messagingSenderId: "000000000000",
    appId: `1:000000000000:web:${deviceName}`,
  };
  const app = initializeApp(config, deviceName);
  const auth = getAuth(app);
  const db = getFirestore(app);

  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
  const fsHost = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  const [fsHostname, fsPort] = fsHost.split(":");

  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  connectFirestoreEmulator(db, fsHostname, Number(fsPort));

  return {
    app,
    auth,
    db,
    config,
    usingEmulators: true,
    emulatorHost: fsHostname,
    authPort: Number(authHost.split(":")[1] || 9099),
    firestorePort: Number(fsPort),
  };
}

describe("Multi-device & offline sync", () => {
  let shared;
  const devices = [];
  const projectId = "himalaya-barcode";

  before(() => {
    shared = loadSharedCompiled();
    devices.push(createDeviceClients("device-1", projectId));
    devices.push(createDeviceClients("device-2", projectId));
    devices.push(createDeviceClients("device-3", projectId));
  });

  after(async () => {
    for (const d of devices) {
      await deleteApp(d.app).catch(() => {});
    }
    fs.rmSync(outDir, { recursive: true, force: true });
  });

  it("converges stock == sum(stockHistory) across 50 mixed changes from 3 devices including offline reconnect", async () => {
    const [d1, d2, d3] = devices;
    if (!getAdminApps().length) {
      initAdminApp({ projectId });
    }
    const adminAuth = getAdminAuth();
    const adminDb = getAdminFirestore();
    const superLoginId = `super-${Date.now()}`;
    const superRec = await adminAuth.createUser({
      email: `${superLoginId}@inventory.local`,
      password: "password123",
      displayName: "Sync Super Admin",
    });
    await adminAuth.setCustomUserClaims(superRec.uid, {
      role: "superAdmin",
      workspaceId: null,
    });
    await adminDb.collection("users").doc(superRec.uid).set({
      id: superRec.uid,
      workspaceId: null,
      displayName: "Sync Super Admin",
      loginId: superLoginId,
      roleId: "superAdmin",
      roleName: "Super Admin",
      permissions: shared.PERMISSIONS,
      active: true,
      createdAt: new Date().toISOString(),
    });

    const owner = await shared.signInWithUserId(d1, {
      loginId: superLoginId,
      password: "password123",
    });
    const ws = await shared.createWorkspace(
      d1,
      owner.user.id,
      { name: "Sync Test Shop", address: "", website: "", logo: "", maxAdmins: 1, maxEmployees: 5 },
      { displayName: "Shop Admin", loginId: `admin-${Date.now()}`, password: "password123" }
    );
    const wsId = ws.id;

    const roles = await shared.listWorkspaceRoles(d1, wsId);
    const fullRole = roles.find((r) => r.id === `${wsId}_employeeFull`);
    const suffix = Date.now();
    await shared.createTeamMember(d1, {
      workspaceId: wsId,
      loginId: `staff2-${suffix}`,
      displayName: "Device 2 Staff",
      password: "password123",
      role: fullRole,
    });
    await shared.createTeamMember(d1, {
      workspaceId: wsId,
      loginId: `staff3-${suffix}`,
      displayName: "Device 3 Staff",
      password: "password123",
      role: fullRole,
    });

    const { product } = await shared.createProduct(d1, {
      workspaceId: wsId,
      workspacePrefix: ws.prefix,
      userId: owner.user.id,
      name: "Sync Test Item",
      price: 100,
      unit: "pcs",
      initialStock: 200,
    });

    // 2. Sign in Device 2 and Device 3
    const s2 = await shared.signInWithUserId(d2, {
      loginId: `staff2-${suffix}`,
      password: "password123",
    });
    const s3 = await shared.signInWithUserId(d3, {
      loginId: `staff3-${suffix}`,
      password: "password123",
    });

    // 3. Subscribe all 3 devices to the same scanned barcode (narrow 1-doc listener)
    const latestOnDevice = [null, null, null];
    const unsubs = await Promise.all(
      [d1, d2, d3].map(
        (dev, idx) =>
          new Promise((resolve, reject) => {
            const u = shared.subscribeProductByBarcode(
              dev,
              wsId,
              product.barcode,
              (res) => {
                if (res.product) {
                  latestOnDevice[idx] = res.product.stock;
                }
                if (!res.fromCache && res.product) {
                  resolve(u);
                }
              },
              reject
            );
          })
      )
    );

    // 4. Fire 40 concurrent online changes across the 3 devices (20 adds, 20 removes)
    const deviceSessions = [
      { client: d1, userId: owner.user.id },
      { client: d2, userId: s2.user.id },
      { client: d3, userId: s3.user.id },
    ];

    const onlineTasks = [];
    for (let i = 0; i < 40; i++) {
      const target = deviceSessions[i % 3];
      const isAdd = i % 2 === 0;
      const amount = (i % 5) + 1;
      onlineTasks.push(
        shared.changeStock(target.client, {
          workspaceId: wsId,
          product: { id: product.id, name: product.name, stock: 200 },
          userId: target.userId,
          type: isAdd ? "add" : "remove",
          amount,
          allowNegativeStock: false,
        })
      );
    }
    await Promise.all(onlineTasks);

    // 5. Simulate offline on Device 3 (airplane mode), make 5 offline changes on Device 3
    //    AND 5 online changes on Device 1 & 2 simultaneously (= 50 mixed changes total!)
    await disableNetwork(d3.db);

    const offlinePromises = [];
    for (let i = 0; i < 5; i++) {
      const isAdd = i % 2 === 0;
      const amount = i + 1;
      offlinePromises.push(
        shared.changeStock(d3, {
          workspaceId: wsId,
          product: { id: product.id, name: product.name, stock: 200 },
          userId: s3.user.id,
          type: isAdd ? "add" : "remove",
          amount,
          allowNegativeStock: false,
          note: `offline-${i}`,
        })
      );
    }

    const concurrentOnline = [];
    for (let i = 0; i < 5; i++) {
      const target = deviceSessions[i % 2];
      const isAdd = i % 2 === 1;
      const amount = i + 2;
      concurrentOnline.push(
        shared.changeStock(target.client, {
          workspaceId: wsId,
          product: { id: product.id, name: product.name, stock: 200 },
          userId: target.userId,
          type: isAdd ? "add" : "remove",
          amount,
          allowNegativeStock: false,
          note: `online-during-offline-${i}`,
        })
      );
    }
    await Promise.all(concurrentOnline);

    // Reconnect Device 3 and wait for offline queue to merge on server
    await enableNetwork(d3.db);
    await waitForPendingWrites(d3.db);
    await Promise.all(offlinePromises);

    // Give listeners a brief moment to receive the final merged snapshot
    await new Promise((r) => setTimeout(r, 300));

    // 6. Verify product stock == exact sum of all stockHistory entries (opening + 50 changes = 51 entries)
    const prodSnap = await getDoc(doc(d1.db, "products", product.id));
    const finalStock = prodSnap.data().stock;

    const histSnap = await getDocs(
      query(
        collection(d1.db, "stockHistory"),
        where("workspaceId", "==", wsId),
        where("productId", "==", product.id)
      )
    );
    assert.equal(histSnap.size, 51);

    let historySum = 0;
    for (const hDoc of histSnap.docs) {
      const h = hDoc.data();
      historySum += h.type === "add" ? h.amount : -h.amount;
    }

    assert.equal(finalStock, historySum);
    assert.deepEqual(latestOnDevice, [finalStock, finalStock, finalStock]);

    for (const u of unsubs) u();
  });

  it("lets a workspace admin add, edit and disable staff within the limits", async () => {
    const [device] = devices;
    const suffix = Date.now();
    const adminDb = getAdminFirestore();
    const superLoginId = `owner-${suffix}`;
    const superRec = await getAdminAuth().createUser({
      email: `${superLoginId}@inventory.local`,
      password: "password123",
    });
    await getAdminAuth().setCustomUserClaims(superRec.uid, { role: "superAdmin" });
    await adminDb.collection("users").doc(superRec.uid).set({
      id: superRec.uid,
      workspaceId: null,
      displayName: "Owner",
      loginId: superLoginId,
      roleId: "superAdmin",
      roleName: "Super Admin",
      permissions: shared.PERMISSIONS,
      active: true,
      createdAt: new Date().toISOString(),
    });

    await shared.signOutSession(device);
    await shared.signInWithUserId(device, { loginId: superLoginId, password: "password123" });
    const ws = await shared.createWorkspace(
      device,
      superRec.uid,
      { name: "Limit Shop", address: "", website: "", logo: "", maxAdmins: 1, maxEmployees: 1 },
      { displayName: "Boss", loginId: `boss-${suffix}`, password: "password123" }
    );
    await shared.signOutSession(device);
    await shared.signInWithUserId(device, { loginId: `boss-${suffix}`, password: "password123" });

    const roles = await shared.listWorkspaceRoles(device, ws.id);
    const full = roles.find((r) => r.id === `${ws.id}_employeeFull`);
    const scanOnly = roles.find((r) => r.id === `${ws.id}_employeeScanOnly`);
    const add = (loginId) =>
      shared.createTeamMember(device, {
        workspaceId: ws.id,
        loginId: `${loginId}-${suffix}`,
        displayName: loginId,
        password: "password123",
        role: full,
      });

    const first = await add("one");
    await assert.rejects(add("two"), /EMPLOYEE_LIMIT/);
    await shared.updateTeamMember(device, ws.id, first.id, {
      displayName: "Renamed",
      role: scanOnly,
    });
    await shared.setUserActiveStatus(device, ws.id, first.id, false);
    await add("two");
    await assert.rejects(
      shared.setUserActiveStatus(device, ws.id, first.id, true),
      /EMPLOYEE_LIMIT/
    );
    const seats = (await adminDb.collection("seats").doc(ws.id).get()).data();
    assert.equal(seats.admins, 1);
    assert.equal(seats.employees, 1);
  });
});
