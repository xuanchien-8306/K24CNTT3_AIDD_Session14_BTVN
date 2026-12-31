import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const root = fileURLToPath(new URL('..', import.meta.url));

function startServer(port, dbPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, 'server.js')], {
      env: {...process.env, PORT: String(port), DB_PATH: dbPath},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server did not start in time. stderr: ${stderr}`));
    }, 5000);

    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('Dang chay')) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}. stderr: ${stderr}`));
    });
  });
}

async function stopServer(proc) {
  if (proc && proc.exitCode === null) {
    await new Promise((resolve) => {
      proc.once('exit', resolve);
      proc.kill();
    });
  }
}

function frontendPreview(service, weight, express) {
  const w = Number(weight);
  if (!(w > 0)) return 0;
  let preview = {wash: 15000, wash_dry: 20000, wash_iron: 30000}[service] * w;
  if (w >= 5) preview = preview * 0.9;
  if (express) preview = preview * 1.3;
  return Math.round(preview);
}

function localDay(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('Change Request: express laundry option', () => {
  const PORT = 4398;
  const BASE_URL = `http://127.0.0.1:${PORT}`;
  let tmpDir;
  let serverProc;

  before(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'laundry-express-test-'));
    serverProc = await startServer(PORT, join(tmpDir, 'test.db'));
  });

  after(async () => {
    await stopServer(serverProc);
    if (tmpDir) rmSync(tmpDir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
  });

  async function postOrder(payload) {
    const res = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(payload),
    });
    return {status: res.status, data: await res.json()};
  }

  it('express under 5kg (3kg wash_dry) adds 30% only without 10% discount = 78,000 and same-day pickup', async () => {
    const {status, data} = await postOrder({
      customer: 'Khách Gấp 3kg',
      phone: '0902000111',
      service: 'wash_dry',
      weight: 3,
      express: true,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 78000);
    assert.equal(data.express, true);
    assert.equal(data.pickupDate, localDay(0));
    assert.equal(data.pickupDate, data.receivedDate);
  });

  it('express 5kg wash_dry applies 10% discount first then +30% = 117,000 and same-day pickup', async () => {
    const {status, data} = await postOrder({
      customer: 'Khách Gấp 5kg',
      phone: '0902000222',
      service: 'wash_dry',
      weight: 5,
      express: true,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 117000);
    assert.equal(data.express, true);
    assert.equal(data.pickupDate, localDay(0));
  });

  it('regular 5kg wash_dry applies 10% discount with no surcharge = 90,000 and +2 days pickup', async () => {
    const {status, data} = await postOrder({
      customer: 'Khách Thường 5kg',
      phone: '0902000333',
      service: 'wash_dry',
      weight: 5,
      express: false,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 90000);
    assert.equal(data.express, false);
    assert.equal(data.pickupDate, localDay(2));
  });

  it('defaults express to false when omitted in POST /api/orders', async () => {
    const {status, data} = await postOrder({
      customer: 'Khách Mặc Định',
      phone: '0902000444',
      service: 'wash',
      weight: 2,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 30000);
    assert.equal(data.express, false);
    assert.equal(data.pickupDate, localDay(2));
  });

  it('rejects non-boolean express value with 400', async () => {
    const {status} = await postOrder({
      customer: 'Khách Sai Kiểu',
      phone: '0902000555',
      service: 'wash',
      weight: 2,
      express: 'false',
    });
    assert.equal(status, 400);
  });

  it('matches frontend preview calculation with backend total across services and weights', async () => {
    const cases = [
      {service: 'wash', weight: 3, express: false},
      {service: 'wash', weight: 3, express: true},
      {service: 'wash', weight: 5, express: true},
      {service: 'wash_dry', weight: 3, express: true},
      {service: 'wash_dry', weight: 5, express: true},
      {service: 'wash_iron', weight: 4.5, express: true},
      {service: 'wash_iron', weight: 5, express: true},
    ];
    for (const c of cases) {
      const {status, data} = await postOrder({
        customer: `Preview ${c.service} ${c.weight}`,
        phone: '0902000666',
        ...c,
      });
      assert.equal(status, 201);
      assert.equal(data.total, frontendPreview(c.service, c.weight, c.express));
    }
  });

  it('orders GET /api/orders with express orders first (newest first), then regular orders (newest first), and persists express on reload', async () => {
    const res = await fetch(`${BASE_URL}/api/orders`);
    assert.equal(res.status, 200);
    const list = await res.json();
    assert.ok(list.length > 0);

    let seenRegular = false;
    let prevExpressId = Infinity;
    let prevRegularId = Infinity;

    for (const o of list) {
      assert.equal(typeof o.express, 'boolean');
      if (o.express) {
        assert.equal(seenRegular, false, 'Express order appeared after regular order');
        assert.ok(o.id < prevExpressId, 'Express orders not sorted newest first');
        prevExpressId = o.id;
      } else {
        seenRegular = true;
        assert.ok(o.id < prevRegularId, 'Regular orders not sorted newest first');
        prevRegularId = o.id;
      }
    }
  });

  it('preserves existing status transitions on express and regular orders', async () => {
    const created = await postOrder({
      customer: 'Luồng Trạng Thái',
      phone: '0902000777',
      service: 'wash_iron',
      weight: 2,
      express: true,
    });
    const id = created.data.id;

    for (const nextStatus of ['washing', 'ready', 'delivered']) {
      const res = await fetch(`${BASE_URL}/api/orders/${id}/status`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({status: nextStatus}),
      });
      assert.equal(res.status, 200);
      const updated = await res.json();
      assert.equal(updated.status, nextStatus);
      assert.equal(updated.express, true);
    }

    const cancelOrder = await postOrder({
      customer: 'Huỷ Phiếu',
      phone: '0902000888',
      service: 'wash',
      weight: 2,
      express: false,
    });
    const cancelRes = await fetch(`${BASE_URL}/api/orders/${cancelOrder.data.id}/status`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({status: 'cancelled'}),
    });
    assert.equal(cancelRes.status, 200);
    const cancelled = await cancelRes.json();
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.express, false);
  });
});

describe('Legacy database migration compatibility', () => {
  const PORT = 4397;
  const BASE_URL = `http://127.0.0.1:${PORT}`;
  let tmpDir;
  let dbPath;
  let serverProc;

  before(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'laundry-migration-test-'));
    dbPath = join(tmpDir, 'legacy.db');
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
      status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
    )`);
    const ins = legacyDb.prepare(
      'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date) VALUES (?,?,?,?,?,?,?,?,?)'
    );
    ins.run('Anh Dũng', '0901000111', 'wash', 3, 45000, 'delivered', '2026-12-29', '2026-12-31', '2026-12-31');
    ins.run('Chị Hạnh', '0901000444', 'wash_dry', 5, 100000, 'received', '2026-12-31', '2027-01-02', null);
    legacyDb.close();
  });

  after(async () => {
    await stopServer(serverProc);
    if (tmpDir) rmSync(tmpDir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
  });

  it('migrates legacy DB without altering old prices or losing records, and supports idempotent restart', async () => {
    serverProc = await startServer(PORT, dbPath);

    const res = await fetch(`${BASE_URL}/api/orders`);
    assert.equal(res.status, 200);
    const orders = await res.json();
    assert.equal(orders.length, 2);

    const hanh = orders.find((o) => o.customer === 'Chị Hạnh');
    const dung = orders.find((o) => o.customer === 'Anh Dũng');
    assert.equal(hanh.total, 100000);
    assert.equal(hanh.express, false);
    assert.equal(hanh.pickupDate, '2027-01-02');
    assert.equal(dung.total, 45000);
    assert.equal(dung.express, false);
    assert.equal(dung.deliveredDate, '2026-12-31');

    // Create a new express order on migrated DB
    const createRes = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Khách Gấp Sau Migration',
        phone: '0903000111',
        service: 'wash_dry',
        weight: 5,
        express: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.total, 117000);
    assert.equal(created.express, true);

    // Restart server to verify idempotent migration and reload persistence
    await stopServer(serverProc);
    serverProc = await startServer(PORT, dbPath);

    const afterRestartRes = await fetch(`${BASE_URL}/api/orders`);
    const afterRestart = await afterRestartRes.json();
    assert.equal(afterRestart.length, 3);
    assert.equal(afterRestart[0].customer, 'Khách Gấp Sau Migration');
    assert.equal(afterRestart[0].express, true);
    assert.equal(afterRestart.find((o) => o.customer === 'Chị Hạnh').total, 100000);
  });
});
