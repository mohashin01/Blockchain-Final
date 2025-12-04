// storage-json.js
import fs from "fs";
import path from "path";

const DB_PATH = path.resolve(process.cwd(), "database.json");

function ensureDB() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      government: { username: null, password: null, linkedAddress: null, totalPaid: "0" },
      taxpayers: []
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf-8");
  }
}

function readDB() {
  ensureDB();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}

function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
}

/* Exported API */
export function getGovernment() {
  return readDB().government;
}

export function setGovernment(data) {
  const db = readDB();
  db.government = { ...db.government, ...data };
  writeDB(db);
}

export function getTaxpayers() {
  return readDB().taxpayers;
}

export function addOrUpdateTaxpayer(taxpayer) {
  const db = readDB();
  const index = db.taxpayers.findIndex(t => t.username === taxpayer.username);

  if (index >= 0) db.taxpayers[index] = { ...db.taxpayers[index], ...taxpayer };
  else db.taxpayers.push(taxpayer);

  writeDB(db);
}

export function updateTaxpayerTotal(username, totalPaid) {
  const db = readDB();
  const t = db.taxpayers.find(t => t.username === username);
  if (t) {
    t.totalPaid = totalPaid;
    writeDB(db);
  }
}
