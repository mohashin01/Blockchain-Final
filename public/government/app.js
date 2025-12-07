/* =========================================================
   GOVERNMENT PORTAL - MAIN APPLICATION LOGIC
   Handles: Login, Signup, Dashboard, and Taxpayers List
   ========================================================= */

const SERVER_URL = "http://localhost:3005";

// --- GLOBAL STATE ---s
let govAddress = null;
// Polling interval removed to prevent API rate limits

/* =========================================================
   1. ROUTER
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');
    
    // Check if we are on Dashboard
    const isDashboard = document.getElementById('connectWalletBtn') || document.getElementById('liveBalanceBDT');
    
    // Check if we are on Taxpayers Page
    const isTaxpayersPage = document.getElementById('taxpayersList'); 

    window.AUTH = { attachStrength: (input, bar) => handlePasswordStrength(input, bar) };

    if (loginForm) initLogin(loginForm);
    else if (signupForm) initSignup(signupForm);
    else if (isDashboard) initDashboard();
    else if (isTaxpayersPage) initTaxpayersPage();
});

/* =========================================================
   2. AUTHENTICATION LOGIC
   ========================================================= */
function initLogin(form) {
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value.trim();
        const statusEl = document.getElementById("status");
        const btn = form.querySelector('.primary-btn');

        if (!email || !password) return showStatus(statusEl, "Please fill in all fields.", true);
        setLoading(btn, true, "Verifying...");

        try {
            const res = await fetch(`${SERVER_URL}/login`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "Login failed");
            if (!data.isAdmin) throw new Error("Access Denied. Government Admins only.");

            sessionStorage.setItem("govUsername", email);
            showStatus(statusEl, "Login successful!", false);
            setTimeout(() => window.location.href = "dashboard.html", 1000);
        } catch (err) {
            console.error(err);
            showStatus(statusEl, err.message, true);
            setLoading(btn, false, "Sign In");
        }
    });
}

function initSignup(form) {
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const firstName = document.getElementById("firstName").value.trim();
        const lastName = document.getElementById("lastName").value.trim();
        const email = document.getElementById("email").value.trim();
        const dob = document.getElementById("dob").value;
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        const pin = document.getElementById("adminPin").value.trim();
        const statusEl = document.getElementById("status");
        const btn = form.querySelector('.primary-btn');

        if (password !== confirmPassword) return showStatus(statusEl, "Passwords do not match.", true);
        if (pin.length < 4) return showStatus(statusEl, "PIN must be at least 4 digits.", true);

        setLoading(btn, true, "Creating Account...");

        const body = { username: email, password, adminPin: pin, fullName: `${firstName} ${lastName}`, dob };

        try {
            const res = await fetch(`${SERVER_URL}/admin/signup`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || "Signup failed");
            showStatus(statusEl, "Account created successfully!", false);
            setTimeout(() => window.location.href = "login.html", 1000);
        } catch (err) {
            showStatus(statusEl, err.message, true);
            setLoading(btn, false, "Create Account");
        }
    });
}

/* =========================================================
   3. DASHBOARD LOGIC
   ========================================================= */
function initDashboard() {
    const username = sessionStorage.getItem('govUsername');
    if (!username) { window.location.href = 'login.html'; return; }

    const usernameDisplay = document.getElementById('username-display');
    if (usernameDisplay) usernameDisplay.textContent = username;

    document.getElementById('connectWalletBtn')?.addEventListener('click', connectWallet);
    document.getElementById('receiveBtn')?.addEventListener('click', openReceiveModal);
    
    setupLogout();
    checkLinkedWallet(username);
}

// --- TAXPAYERS PAGE LOGIC ---
async function initTaxpayersPage() {
    const username = sessionStorage.getItem('govUsername');
    if (!username) { window.location.href = 'login.html'; return; }
    
    const usernameDisplay = document.getElementById('username-display');
    if (usernameDisplay) usernameDisplay.textContent = username;
    
    setupLogout();

    try {
        const res = await fetch(`${SERVER_URL}/getTaxpayers`);
        const data = await res.json();
        
        const countBadge = document.getElementById('userCountBadge');
        if(countBadge) countBadge.textContent = (data.taxpayers || []).length;

        renderTaxpayersTable(data.taxpayers || [], data.ethPriceBDT || 0);
    } catch (err) {
        console.error("Failed to load taxpayers", err);
    }
}

// --- RENDER TAXPAYERS TABLE ---
function renderTaxpayersTable(users, bdtPrice) {
    const tbody = document.getElementById('taxpayersList');
    if (!tbody) return;
    
    if (users.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:30px; color:#aaa;">No registered taxpayers found.</td></tr>`;
        return;
    }

    tbody.innerHTML = users.map(user => {
        const walletDisplay = user.linkedAddress ? 
            `<span class="wallet-badge"><i class="fa-brands fa-ethereum"></i> ${user.linkedAddress.slice(0,6)}...${user.linkedAddress.slice(-4)}</span>` 
            : `<span class="status-badge status-inactive" style="background:#f3f4f6; color:#9ca3af;">Not Linked</span>`;
        
        const statusBadge = user.linkedAddress
            ? `<span class="status-badge status-active"><i class="fa-solid fa-check-circle"></i> Active</span>`
            : `<span class="status-badge status-inactive"><i class="fa-solid fa-clock"></i> Pending</span>`;

        const ethTotal = parseFloat(user.totalPaidEth);
        const bdtTotal = ethTotal * bdtPrice;

        return `
            <tr>
                <td>
                    <div class="user-cell">
                        <div class="user-icon"><i class="fa-solid fa-user"></i></div>
                        <div class="user-info"><div>${user.fullName || "Unknown Name"}</div><span>${user.username}</span></div>
                    </div>
                </td>
                <td>${walletDisplay}</td>
                <td>
                    <div style="font-weight:700; color:#1e3a8a;">৳ ${bdtTotal.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div style="font-size:12px; color:#6b7280; margin-top:2px;">${ethTotal.toFixed(4)} ETH</div>
                </td>
                <td>${statusBadge}</td>
            </tr>
        `;
    }).join('');
}

// --- SHARED UTILS ---
function setupLogout() {
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
        sessionStorage.clear();
        window.location.href = '../../index.html';
    });
}

async function checkLinkedWallet(username) {
    try {
        const res = await fetch(`${SERVER_URL}/getLinkedWallet/${username}`);
        const data = await res.json();
        if (res.ok && data.walletAddress) showWalletView(data.walletAddress);
        else showConnectView();
    } catch (err) { console.error(err); showConnectView(); }
}

function showConnectView() {
    document.getElementById('connect-view')?.classList.remove('hidden');
    document.getElementById('wallet-view')?.classList.add('hidden');
}

function showWalletView(address) {
    govAddress = address;
    document.getElementById('connect-view')?.classList.add('hidden');
    document.getElementById('wallet-view')?.classList.remove('hidden');
    const etherscanLink = document.getElementById('etherscan-link');
    if(etherscanLink) etherscanLink.href = `https://sepolia.etherscan.io/address/${address}`;
    sessionStorage.setItem('govWalletAddress', address);
    
    fetchData();
    // Note: Polling removed to avoid rate limit
}

async function connectWallet() {
    if (!window.ethereum) return alert('MetaMask is not installed.');
    try {
        await window.ethereum.request({ method: 'eth_requestAccounts' });
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        const username = sessionStorage.getItem('govUsername');
        const res = await fetch(`${SERVER_URL}/linkWallet`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, walletAddress: address, isAdmin: true })
        });
        if (!res.ok) throw new Error('Failed to link wallet.');
        showWalletView(address);
    } catch (err) { alert('Connection failed: ' + err.message); }
}

async function fetchData() {
    if (!govAddress) return;
    fetchLiveBalance(govAddress);
    fetchDatabaseTotal();
    fetchTransactions(govAddress);
}

// --- MAIN DASHBOARD: FETCH BALANCE (Updated for BDT Big) ---
async function fetchLiveBalance(address) {
    try {
        const res = await fetch(`${SERVER_URL}/getBalance`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address })
        });
        const data = await res.json();
        
        const ethVal = parseFloat(data.balanceEth);
        const usdVal = (ethVal * (data.ethPriceUSD || 0));
        const bdtVal = (ethVal * (data.ethPriceBDT || 0));

        const elBDT = document.getElementById('liveBalanceBDT');
        const elETH = document.getElementById('liveBalanceETH');
        const elUSD = document.getElementById('liveBalanceUSD');
        
        // BDT IS BIG
        if(elBDT) elBDT.textContent = `৳ ${bdtVal.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        
        // ETH/USD SMALL
        if(elETH) elETH.textContent = `${ethVal.toFixed(4)} ETH`;
        if(elUSD) elUSD.textContent = `$${usdVal.toFixed(2)} USD`;

    } catch (err) {}
}

// --- MAIN DASHBOARD: TOTAL REVENUE (Updated for BDT Big) ---
async function fetchDatabaseTotal() {
    try {
        const res = await fetch(`${SERVER_URL}/getTotalCollected`);
        const data = await res.json();
        
        const ethVal = parseFloat(data.totalEth);
        const bdtVal = ethVal * (data.ethPriceBDT || 0);

        const elBDT = document.getElementById('dbRevenueBDT'); // Needs to match HTML
        const elETH = document.getElementById('dbRevenueETH'); // Needs to match HTML

        if(elBDT) elBDT.textContent = `৳ ${bdtVal.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        if(elETH) elETH.textContent = `${ethVal.toFixed(4)} ETH`;

    } catch (err) {}
}

// --- MAIN DASHBOARD: FETCH TRANSACTIONS ---
async function fetchTransactions(address) {
    try {
        const res = await fetch(`${SERVER_URL}/getTransactions`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address })
        });
        const data = await res.json();
        
        // Pass BDT Rate (data.ethPriceBDT) to Renderer
        renderTransactions(data.result || [], data.ethPriceBDT || 0);
    } catch (err) { console.error("Tx error:", err); }
}

// --- UPDATED: RENDER DASHBOARD TRANSACTIONS (WITH BDT) ---
function renderTransactions(txs, bdtPrice) {
    const tbody = document.getElementById('txTableBody');
    if (!tbody) return;
    
    if (txs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty-row">No tax payments received yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = txs.map(tx => {
        const fullHash = tx.txHash || '#';
        const shortHash = tx.txHash ? `${tx.txHash.slice(0, 6)}...${tx.txHash.slice(-4)}` : 'Unknown';
        const from = tx.payerAddress ? `${tx.payerAddress.slice(0, 6)}...${tx.payerAddress.slice(-4)}` : 'Unknown';
        const date = new Date(tx.timestamp).toLocaleString();
        const amtEth = parseFloat(tx.amountEth).toFixed(4);
        const name = tx.fullName || "Unknown";

        // Calculate BDT Amount
        const bdtVal = parseFloat(tx.amountEth) * bdtPrice;
        const bdtString = bdtVal.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        return `
            <tr>
                <td><a href="https://sepolia.etherscan.io/tx/${fullHash}" target="_blank" style="color:var(--primary); font-family:monospace;">${shortHash}</a></td>
                <td style="font-weight:600; color:#374151;">${name}</td>
                <td style="font-family:monospace; font-size:0.85rem;">${from}</td>
                <td>
                    <div style="font-weight:700; color:#1e3a8a;">৳ ${bdtString}</div>
                    <div style="font-size:11px; color:#6b7280;">${amtEth} ETH</div>
                </td>
                <td style="font-size:0.85rem;">${date}</td>
            </tr>
        `;
    }).join('');
}

function showStatus(el, msg, isError) {
    if (!el) return;
    el.textContent = msg;
    el.className = isError ? 'status error' : 'status success';
}
function setLoading(btn, isLoading, text) {
    if (!btn) return;
    btn.disabled = isLoading;
    btn.textContent = text;
}
function handlePasswordStrength(input, bar) {
    if (!bar) return;
    const len = input.value.length;
    let width = Math.min(len * 10, 100);
    bar.style.width = width + '%';
    bar.style.backgroundColor = width > 60 ? '#16a34a' : 'orange';
}
function openReceiveModal() {
    const m = document.getElementById('receiveModal');
    if(m) {
        m.classList.remove('hidden');
        m.innerHTML = `<div class="modal-content"><button class="close-btn" onclick="this.parentElement.parentElement.classList.add('hidden')">&times;</button><h3>Treasury Address</h3><div id="qrcode" class="qr-code"></div><p class="address-text">${govAddress || 'Not set'}</p></div>`;
        setTimeout(() => new QRCode(document.getElementById('qrcode'), { text: govAddress, width:150, height:150 }), 50);
    }
}