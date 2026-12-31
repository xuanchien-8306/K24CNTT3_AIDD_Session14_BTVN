import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = 4399;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function startServer(dbPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, 'server.js')], {
      env: {...process.env, PORT: String(PORT), DB_PATH: dbPath},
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

async function createOrder(payload) {
  const res = await fetch(`${BASE_URL}/api/orders`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return {status: res.status, data};
}

describe('Bug #7 regression: 10% discount for orders starting at 5kg', () => {
  let tmpDir;
  let serverProc;

  before(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'laundry-shop-test-'));
    const dbPath = join(tmpDir, 'test.db');
    serverProc = await startServer(dbPath);
  });

  after(async () => {
    if (serverProc && serverProc.exitCode === null) {
      await new Promise((resolve) => {
        serverProc.once('exit', resolve);
        serverProc.kill();
      });
    }
    if (tmpDir) {
      rmSync(tmpDir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
    }
  });

  it('applies 10% discount for exactly 5kg wash_dry (90,000 VND)', async () => {
    const {status, data} = await createOrder({
      customer: 'Chị Hạnh',
      phone: '0901000444',
      service: 'wash_dry',
      weight: 5,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 90000);
  });

  it('applies 10% discount for exactly 5kg wash (67,500 VND)', async () => {
    const {status, data} = await createOrder({
      customer: 'Anh Minh',
      phone: '0901000666',
      service: 'wash',
      weight: 5,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 67500);
  });

  it('applies 10% discount for exactly 5kg wash_iron (135,000 VND)', async () => {
    const {status, data} = await createOrder({
      customer: 'Chị Hoa',
      phone: '0901000777',
      service: 'wash_iron',
      weight: 5,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 135000);
  });

  it('does not apply discount below 5kg (4.9kg wash_dry = 98,000 VND)', async () => {
    const {status, data} = await createOrder({
      customer: 'Anh Nam',
      phone: '0901000888',
      service: 'wash_dry',
      weight: 4.9,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 98000);
  });

  it('applies 10% discount above 5kg (6kg wash_dry = 108,000 VND)', async () => {
    const {status, data} = await createOrder({
      customer: 'Chị Thu',
      phone: '0901000999',
      service: 'wash_dry',
      weight: 6,
    });
    assert.equal(status, 201);
    assert.equal(data.total, 108000);
  });
});
