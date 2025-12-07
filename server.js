import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { ethers } from "ethers";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config(); // read .env in project root

// -------------------- ES MODULE __dirname --------------------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// -------------------- App init --------------------
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public"))); // serve static frontend

// -------------------- DB (JSON) --------------------
const DB_PATH = path.join(__dirname, "wallets.json");

// Create if missing
if (!fs.existsSync(DB_PATH)) {
    const initialDB = {
        government: {},
        taxpayers: [],
        payments: [] 
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initialDB, null, 2), "utf-8");
}

const readDB = () => {
    try {
        const data = fs.readFileSync(DB_PATH, "utf-8");
        return JSON.parse(data);
    } catch (error) {
        console.error("Error reading DB:", error);
        return { government: {}, taxpayers: [], payments: [] };
    }
};

const writeDB = (data) => fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");

// -------------------- Config --------------------
const ADMIN_PIN = process.env.ADMIN_PIN || "11111";
const SEPOLIA_RPC_URL = process.env.SEPOLIA_RPC_URL || "https://eth-sepolia.g.alchemy.com/v2/your_key";
const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL);

// ============================================================
// 🚀 RATE LIMIT FIX: 12-HOUR PRICE CACHING
// ============================================================

// 1. Setup Cache Variables (Default values prevent crash if API fails)
let priceCache = {
    usd: 3005,      
    bdt: 372000,    
    lastFetch: 0    
};

// 12 Hours in milliseconds
const CACHE_DURATION = 12 * 60 * 60 * 1000; 

async function fetchEthPrices() {
    const now = Date.now();

    // 2. CHECK: Is the data fresh?
    // If current time minus last fetch is less than 12 hours, return saved data.
    if (now - priceCache.lastFetch < CACHE_DURATION) {
        return priceCache; 
    }

    try {
        // 3. If data is old, fetch new from API
        console.log("⏳ 12 Hours passed. Fetching new prices from CoinGecko...");
        const res = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd,bdt");
        
        if (!res.ok) throw new Error("CoinGecko failed");
        
        const json = await res.json();

        // 4. Update the cache
        priceCache.usd = json.ethereum?.usd || priceCache.usd;
        priceCache.bdt = json.ethereum?.bdt || priceCache.bdt;
        priceCache.lastFetch = now;

        console.log("✅ Prices updated successfully:", priceCache);
        return priceCache;

    } catch (e) {
        console.warn("⚠️ API Rate Limit/Error. Serving cached prices to prevent crash.");
        return priceCache; 
    }
}

// -------------------- /getBalance --------------------
app.post("/getBalance", async (req, res) => {
    const { address } = req.body;
    // Allow dummy address for price checking
    if (!address) return res.status(400).json({ error: "Address required" });

    try {
        let balanceEth = "0.0";
        // Only fetch balance if it's a real looking address
        if (ethers.isAddress(address)) {
             const balanceWei = await provider.getBalance(address);
             balanceEth = ethers.formatEther(balanceWei);
        }
        
        // Uses the cached function
        const prices = await fetchEthPrices();
        
        res.json({ 
            balanceEth, 
            ethPriceUSD: prices.usd,
            ethPriceBDT: prices.bdt 
        });
    } catch (err) {
        console.error("Error /getBalance:", err);
        res.status(500).json({ error: "Failed to fetch balance" });
    }
});

// -------------------- /getTransactions (FIXED) --------------------
app.post("/getTransactions", async (req, res) => { // Added 'async'
    try {
        const db = readDB();
        
        // FIX: Fetch live prices so frontend can calculate BDT
        const prices = await fetchEthPrices();

        const allTaxes = (db.taxpayers || []).flatMap(user => {
            const name = user.fullName || "Unknown User";
            return (user.paidTaxes || []).map(tx => ({
                ...tx,          
                fullName: name  
            }));
        });

        allTaxes.sort((a, b) => b.timestamp - a.timestamp);

        // FIX: Send 'ethPriceBDT' in response
        res.json({ 
            status: "1", 
            result: allTaxes,
            ethPriceBDT: prices.bdt 
        });
    } catch (err) {
        console.error("Error /getTransactions:", err);
        res.status(500).json({ error: "Failed to read transactions" });
    }
});

// ==========================================
//  USER PROFILE & TAX LOGIC
// ==========================================

// --- Get User Details (Check Tax Status) ---
app.get("/getUserDetails/:username", (req, res) => {
    try {
        const { username } = req.params;
        const db = readDB();
        const user = db.taxpayers.find((u) => u.username === username);
        
        if (!user) return res.status(404).json({ message: "User not found" });

        // NEW: Calculate Total Paid ETH so frontend knows if tax is cleared
        const totalPaidEth = (user.paidTaxes || []).reduce((sum, tx) => sum + (Number(tx.amountEth) || 0), 0);

        res.json({
            username: user.username,
            fullName: user.fullName,
            linkedAddress: user.linkedAddress,
            tin: user.tin || null,
            taxPayable: user.taxPayable || 0,
            totalPaidEth: totalPaidEth 
        });
    } catch (err) {
        console.error("Error getting user details:", err);
        res.status(500).json({ message: "Error fetching user" });
    }
});

// --- Update Profile & Save Calculated Tax ---
app.post("/updateTaxProfile", (req, res) => {
    try {
        const { username, tin, annualIncome, calculatedTax } = req.body;
        const db = readDB();
        const user = db.taxpayers.find((u) => u.username === username);

        if (!user) return res.status(404).json({ message: "User not found" });

        // Update user record
        user.tin = tin;
        user.annualIncome = Number(annualIncome);
        user.taxPayable = Number(calculatedTax);

        writeDB(db);
        res.json({ message: "Profile updated", taxPayable: user.taxPayable });
    } catch (err) {
        console.error("Error updating profile:", err);
        res.status(500).json({ message: "Error updating profile" });
    }
});

// ==========================================
//  AUTH ROUTERS
// ==========================================

app.post("/signup", (req, res) => {
    const { username, password, fullName } = req.body;
    const db = readDB();
    if (db.taxpayers.find((u) => u.username === username)) {
        return res.status(400).json({ message: "Username already taken" });
    }
    db.taxpayers.push({ 
        username, 
        password, 
        fullName: fullName || null, 
        linkedAddress: null, 
        paidTaxes: [],
        tin: null,        
        taxPayable: 0     
    });
    writeDB(db);
    res.status(201).json({ message: "Account created successfully!" });
});

app.post("/admin/signup", (req, res) => {
    const { username, password, adminPin } = req.body;
    if (adminPin !== ADMIN_PIN) return res.status(403).json({ message: "Incorrect Admin PIN" });
    const db = readDB();
    if (db.government && db.government.username) return res.status(409).json({ message: "Admin already exists" });
    db.government = { username, password, linkedAddress: null };
    writeDB(db);
    res.status(201).json({ message: "Admin account created" });
});

app.post("/login", (req, res) => {
    const { username, password } = req.body;
    const db = readDB();
    if (db.government && db.government.username === username && db.government.password === password) {
        return res.json({ message: "Login successful", username, isAdmin: true });
    }
    const user = db.taxpayers.find((u) => u.username === username && u.password === password);
    if (user) return res.json({ message: "Login successful", username, isAdmin: false });
    res.status(401).json({ message: "Invalid credentials" });
});

// -------------------- linkWallet --------------------
app.post("/linkWallet", (req, res) => {
    const { username, walletAddress, isAdmin } = req.body;
    const db = readDB();

    if (isAdmin) {
        db.government = db.government || {};
        db.government.linkedAddress = walletAddress;
        writeDB(db);
        return res.json({ message: "Admin wallet linked" });
    }

    const user = db.taxpayers.find((u) => u.username === username);
    if (!user) return res.status(404).json({ message: "User not found" });

    const conflict = db.taxpayers.find(
        (u) => u.linkedAddress && u.linkedAddress.toLowerCase() === walletAddress.toLowerCase() && u.username !== username
    );
    if (conflict) return res.status(409).json({ message: "Wallet already linked to another user" });

    user.linkedAddress = walletAddress;
    writeDB(db);
    res.json({ message: "Wallet linked" });
});

// -------------------- getLinkedWallet --------------------
app.get("/getLinkedWallet/:username", (req, res) => {
    const { username } = req.params;
    const db = readDB();
    if (db.government && db.government.username === username) return res.json({ walletAddress: db.government.linkedAddress || null });
    const user = db.taxpayers.find((u) => u.username === username);
    if (user && user.linkedAddress) return res.json({ walletAddress: user.linkedAddress });
    res.status(404).json({ message: "Wallet not found" });
});

// -------------------- getTaxpayers (computed totals) --------------------
app.get("/getTaxpayers", async (req, res) => {
    try {
        const db = readDB();
        const prices = await fetchEthPrices();

        const taxpayers = (db.taxpayers || []).map((u) => {
            const paid = (u.paidTaxes || []).reduce((s, p) => s + Number(p.amountEth || 0), 0);
            return {
                username: u.username,
                fullName: u.fullName || null,
                linkedAddress: u.linkedAddress || null,
                totalPaidEth: paid,
            };
        });

        res.json({ taxpayers, ethPriceBDT: prices.bdt });
    } catch (err) {
        console.error("/getTaxpayers error", err);
        res.status(500).json({ message: "Failed to read taxpayers" });
    }
});

// -------------------- getTotalCollected --------------------
app.get("/getTotalCollected", async (req, res) => {
    try {
        const db = readDB();
        const all = (db.taxpayers || []).flatMap((u) => u.paidTaxes || []);
        const generalPayments = db.payments || [];
        
        const allTransactions = [...all, ...generalPayments];
        
        const totalEth = allTransactions.reduce((s, tx) => s + Number(tx.amountEth || 0), 0);
        const prices = await fetchEthPrices();

        res.json({
            totalEth,
            ethPriceUSD: prices.usd,
            ethPriceBDT: prices.bdt
        });
    } catch (err) {
        console.error("/getTotalCollected error", err);
        res.status(500).json({ message: "Failed to compute total" });
    }
});

// -------------------- recordPayment --------------------
app.post("/recordPayment", (req, res) => {
    try {
        const { username, payerAddress, amountEth, txHash, timestamp } = req.body;
        const db = readDB();

        let user = null;
        if (username) {
            user = db.taxpayers.find((u) => u.username === username);
        } else if (payerAddress) {
            user = db.taxpayers.find((u) => u.linkedAddress && u.linkedAddress.toLowerCase() === payerAddress.toLowerCase());
        }

        const payment = {
            payerAddress: payerAddress || null,
            amountEth: Number(amountEth || 0),
            txHash: txHash || null,
            timestamp: timestamp || Date.now()
        };

        if (user) {
            user.paidTaxes = user.paidTaxes || [];
            user.paidTaxes.push(payment);
            // Reset tax payable after payment if you want (Optional)
            // user.taxPayable = 0; 
            writeDB(db);
            return res.json({ message: "Recorded to user", user: user.username });
        } else {
            db.payments = db.payments || [];
            db.payments.push(payment);
            writeDB(db);
            return res.json({ message: "Recorded to general payments" });
        }
    } catch (err) {
        console.error("recordPayment error", err);
        res.status(500).json({ message: "Failed to record payment" });
    }
});

// -------------------- Static page routes --------------------
app.get("/taxpayer/login", (req, res) => res.sendFile(path.join(__dirname, "public/taxpayer/login.html")));
app.get("/taxpayer/signup", (req, res) => res.sendFile(path.join(__dirname, "public/taxpayer/signup.html")));
app.get("/taxpayer/dashboard", (req, res) => res.sendFile(path.join(__dirname, "public/taxpayer/dashboard.html")));
app.get("/taxpayer/complete-profile.html", (req, res) => res.sendFile(path.join(__dirname, "public/taxpayer/complete-profile.html")));

app.get("/government/login", (req, res) => res.sendFile(path.join(__dirname, "public/government/login.html")));
app.get("/government/signup", (req, res) => res.sendFile(path.join(__dirname, "public/government/signup.html")));
app.get("/government/dashboard", (req, res) => res.sendFile(path.join(__dirname, "public/government/dashboard.html")));
app.get("/government/taxpayers", (req, res) => res.sendFile(path.join(__dirname, "public/government/taxpayers.html")));

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public/index.html")));

// -------------------- Start --------------------
const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
    console.log(`✅ Server running at http://localhost:${PORT}`);
});