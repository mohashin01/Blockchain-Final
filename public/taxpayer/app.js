/* =========================================================
   TAXPAYER PORTAL - MAIN LOGIC
   Handles: Login, Dashboard, and Blockchain Payments
   (Signup logic is handled directly in signup.html)
   ========================================================= */

const SERVER_URL = "http://localhost:3005";

// --- SMART CONTRACT ADDRESS (Sepolia) ---
const TAX_CONTRACT_ADDRESS = "0xf54cFdEa10fdA44E42962274386c760d4E4F87e2"; 

const TAX_CONTRACT_ABI = [
  { "inputs": [{ "internalType": "address", "name": "_treasuryAddress", "type": "address" }], "stateMutability": "nonpayable", "type": "constructor" },
  { "anonymous": false, "inputs": [ { "indexed": true, "internalType": "address", "name": "taxpayer", "type": "address" }, { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }, { "indexed": false, "internalType": "uint256", "name": "timestamp", "type": "uint256" } ], "name": "TaxPaid", "type": "event" },
  { "inputs": [], "name": "payTax", "outputs": [], "stateMutability": "payable", "type": "function" }
];

let userAddress = null;

/* =========================================================
   1. ROUTER
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const isDashboard = document.getElementById('username-display');

    if (loginForm) initLogin(loginForm);
    else if (isDashboard) initDashboard();
});

/* =========================================================
   2. AUTHENTICATION (Login Only)
   ========================================================= */
function initLogin(form) {
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value.trim();
        const status = document.getElementById("status");
        const btn = form.querySelector('.primary-btn');

        if (!email || !password) return showStatus(status, "Enter credentials.", true);
        setLoading(btn, true, "Verifying...");

        try {
            const res = await fetch(`${SERVER_URL}/login`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: email, password })
            });
            const data = await res.json();
            
            if (!res.ok) throw new Error(data.message || "Login failed");

            sessionStorage.setItem("username", email);
            showStatus(status, "Login successful!", false);
            setTimeout(() => window.location.href = "dashboard.html", 1000);
        } catch (err) {
            showStatus(status, err.message, true);
            setLoading(btn, false, "Log In");
        }
    });
}

/* =========================================================
   3. DASHBOARD LOGIC
   ========================================================= */
function initDashboard() {
    const username = sessionStorage.getItem("username");
    if (!username) { window.location.href = "login.html"; return; }

    document.getElementById("username-display").textContent = username;
    document.getElementById("connectWalletBtn").addEventListener("click", connectWallet);
    
    // Logout Logic
    document.getElementById("logoutBtn").addEventListener("click", () => {
        sessionStorage.clear();
        window.location.href = '../../index.html';
    });

    checkLinkedWallet(username);
    checkTaxStatus(username);
}

// --- STATUS CARDS (Assessment Complete / Action Required / Tax Cleared) ---
async function checkTaxStatus(username) {
    const container = document.getElementById('tax-action-container');
    if (!container) return;

    try {
        // 1. Get User Details
        const res = await fetch(`${SERVER_URL}/getUserDetails/${username}`);
        const user = await res.json();

        // 2. Get Live Prices
        const priceRes = await fetch(`${SERVER_URL}/getBalance`, { 
            method: 'POST', headers: {'Content-Type':'application/json'}, 
            body: JSON.stringify({address: '0x0000000000000000000000000000000000000000'}) 
        }); 
        const priceData = await priceRes.json();
        const bdtRate = priceData.ethPriceBDT || 372000;

        // 3. Calculate Remaining Balance
        const taxPayableBDT = user.taxPayable || 0;
        const totalPaidEth = user.totalPaidEth || 0;
        
        // Convert paid ETH back to BDT
        const totalPaidBDT = totalPaidEth * bdtRate;
        
        // Calculate remaining (buffer of 50 Taka for exchange rate fluctuations)
        const remainingBDT = taxPayableBDT - totalPaidBDT;
        const isFullyPaid = taxPayableBDT > 0 && remainingBDT <= 50; 

        if (isFullyPaid) {
            // === SCENARIO: TAX CLEARED (Green Card) ===
            container.innerHTML = `
                <div style="background: linear-gradient(to right, #f0fdf4, #dcfce7); border: 1px solid #86efac; border-left: 6px solid #16a34a; border-radius: 24px; padding: 30px; box-shadow: 0 15px 40px -10px rgba(22, 163, 74, 0.15); position: relative; overflow: hidden; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px;">
                    
                    <i class="fa-solid fa-medal" style="position: absolute; right: -20px; top: -30px; font-size: 14rem; color: rgba(22, 163, 74, 0.08); transform: rotate(15deg); pointer-events: none;"></i>

                    <div style="z-index: 10; flex: 1; min-width: 280px;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                            <span style="background: #16a34a; color: white; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; padding: 6px 14px; border-radius: 30px;">
                                <i class="fa-solid fa-check-double"></i> TAX CLEARED
                            </span>
                            <span style="color: #166534; font-size: 0.9rem; font-weight: 600;">FY 2024-2025</span>
                        </div>
                        <div style="display: flex; align-items: baseline; gap: 8px;">
                            <h2 style="font-size: 3rem; font-weight: 800; color: #14532d; line-height: 1; margin: 0;">
                                ৳ 0.00
                            </h2>
                            <span style="font-size: 1.2rem; color: #15803d; font-weight: 600;">BDT</span>
                        </div>
                        <p style="margin-top: 10px; color: #166534; font-size: 1rem; font-weight: 600;">
                            <i class="fa-solid fa-circle-check"></i> You have successfully paid your tax for this year.
                        </p>
                    </div>

                    <div style="z-index: 10;">
                        <button disabled style="background: #bbf7d0; color: #15803d; border: none; padding: 16px 40px; border-radius: 14px; font-size: 1.1rem; font-weight: 700; cursor: not-allowed; display: flex; align-items: center; gap: 10px; opacity: 0.8;">
                            Payment Complete <i class="fa-solid fa-lock"></i>
                        </button>
                    </div>
                </div>
            `;

        } else if (taxPayableBDT > 0) {
            // === SCENARIO: PAY REMAINING ===
            const payAmountBDT = Math.max(0, remainingBDT);
            const ethAmount = (payAmountBDT / bdtRate).toFixed(5);

            container.innerHTML = `
                <div style="background: linear-gradient(to right, #ffffff, #f0fdf4); border: 1px solid #bbf7d0; border-left: 6px solid #10b981; border-radius: 24px; padding: 30px; box-shadow: 0 15px 40px -10px rgba(16, 185, 129, 0.1); position: relative; overflow: hidden; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px;">
                    
                    <i class="fa-solid fa-file-invoice-dollar" style="position: absolute; right: -20px; top: -30px; font-size: 12rem; color: rgba(16, 185, 129, 0.05); transform: rotate(10deg); pointer-events: none;"></i>

                    <div style="z-index: 10; flex: 1; min-width: 280px;">
                         <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                            <span style="background: #dcfce7; color: #15803d; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; padding: 6px 14px; border-radius: 30px;">
                                <i class="fa-solid fa-check-circle"></i> Assessment Complete
                            </span>
                            <span style="color: #64748b; font-size: 0.9rem; font-weight: 600;">FY 2024-2025</span>
                        </div>
                        <div style="display: flex; align-items: baseline; gap: 8px;">
                            <h2 style="font-size: 3rem; font-weight: 800; color: #14532d; line-height: 1; margin: 0;">
                                ৳ ${payAmountBDT.toLocaleString('en-BD', {maximumFractionDigits: 0})}
                            </h2>
                            <span style="font-size: 1.2rem; color: #15803d; font-weight: 600;">BDT</span>
                        </div>
                        <p style="margin-top: 8px; color: #475569; font-size: 0.95rem; font-weight: 500;">
                            Equivalent Blockchain Value: <span style="background: #eff6ff; color: #1e40af; padding: 2px 8px; border-radius: 6px;">${ethAmount} ETH</span>
                        </p>
                    </div>

                    <div style="z-index: 10; display: flex; gap: 12px; align-items: center;">
                        <a href="complete-profile.html" style="text-decoration: none; background: white; border: 1px solid #cbd5e1; padding: 14px 24px; border-radius: 14px; font-weight: 700; color: #475569; transition: all 0.2s;">
                            Recalculate
                        </a>
                        <button id="payTaxBtnDynamic" style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); border: none; color: white; padding: 16px 40px; border-radius: 14px; font-size: 1.1rem; font-weight: 700; cursor: pointer; box-shadow: 0 10px 25px rgba(22, 163, 74, 0.3); display: flex; align-items: center; gap: 10px; transition: transform 0.2s;">
                            Pay Now <i class="fa-solid fa-arrow-right"></i>
                        </button>
                    </div>
                </div>
            `;
            document.getElementById('payTaxBtnDynamic').addEventListener('click', () => handlePayTax(ethAmount));

        } else {
            // === SCENARIO: ACTION REQUIRED (Assessment Pending) ===
            container.innerHTML = `
                <div style="background: #ffffff; border: 1px solid #fed7aa; border-left: 6px solid #f97316; border-radius: 24px; padding: 40px; box-shadow: 0 15px 40px -10px rgba(249, 115, 22, 0.1); position: relative; overflow: hidden; text-align: center;">
                    
                    <div style="position: relative; z-index: 10;">
                        <div style="width: 70px; height: 70px; background: #fff7ed; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 20px; box-shadow: 0 5px 15px rgba(249, 115, 22, 0.1);">
                            <i class="fa-solid fa-clipboard-list" style="font-size: 2rem; color: #ea580c;"></i>
                        </div>
                        
                        <h3 style="font-size: 1.8rem; font-weight: 800; color: #1f2937; margin-bottom: 10px;">Pending Tax Assessment</h3>
                        
                        <p style="color: #64748b; font-size: 1rem; margin: 0 auto 30px auto; max-width: 500px; line-height: 1.6;">
                            Your tax profile for fiscal year <strong style="color: #0f172a;">2024-2025</strong> is incomplete. Please provide your income details to calculate your liability.
                        </p>
                        
                        <a href="complete-profile.html" style="background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); color: white; text-decoration: none; padding: 16px 40px; border-radius: 50px; font-weight: 700; font-size: 1.1rem; box-shadow: 0 10px 25px rgba(234, 88, 12, 0.3); display: inline-flex; align-items: center; gap: 10px; transition: transform 0.2s ease-in-out;">
                            Start Assessment <i class="fa-solid fa-arrow-right-long"></i>
                        </a>
                    </div>
                </div>
            `;
        }
    } catch (err) { console.error(err); }
}

async function checkLinkedWallet(username) {
    try {
        const res = await fetch(`${SERVER_URL}/getLinkedWallet/${username}`);
        const data = await res.json();
        if(data.walletAddress) showWalletView(data.walletAddress);
        else showConnectView();
    } catch(e) { showConnectView(); }
}

function showConnectView() {
    document.getElementById("connect-view").classList.remove("hidden");
    document.getElementById("wallet-view").classList.add("hidden");
}

function showWalletView(address) {
    userAddress = address;
    document.getElementById("connect-view").classList.add("hidden");
    document.getElementById("wallet-view").classList.remove("hidden");
    document.getElementById("etherscan-link").href = `https://sepolia.etherscan.io/address/${address}`;
    sessionStorage.setItem("walletAddress", address);
    fetchData(); 
}

async function connectWallet() {
    if (!window.ethereum) return alert("MetaMask is required.");
    try {
        await window.ethereum.request({ method: "eth_requestAccounts" });
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        const username = sessionStorage.getItem("username");

        await fetch(`${SERVER_URL}/linkWallet`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, walletAddress: address, isAdmin: false })
        });

        showWalletView(address);
    } catch (err) { alert("Connection failed"); }
}

// --- FETCH DATA & UPDATE DASHBOARD ---
async function fetchData() {
    if (!userAddress) return;
    try {
        const res = await fetch(`${SERVER_URL}/getBalance`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ address: userAddress })
        });
        const data = await res.json();
        const eth = parseFloat(data.balanceEth);
        const bdtRate = data.ethPriceBDT || 0;
        const usdRate = data.ethPriceUSD || 0;
        const bdtVal = eth * bdtRate;
        const usdVal = eth * usdRate;

        const elBDT = document.getElementById("liveBalanceBDT");
        if(elBDT) elBDT.textContent = `৳ ${bdtVal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}`;

        const elETH = document.getElementById("liveBalanceETH");
        const elUSD = document.getElementById("liveBalanceUSD");
        if(elETH) elETH.textContent = `${eth.toFixed(4)} ETH`;
        if(elUSD) elUSD.textContent = `$${usdVal.toFixed(2)} USD`;
        
        // FETCH HISTORY AND FIX LOADING ISSUE
        fetchDBHistory(userAddress, bdtRate);

    } catch (e) { console.error(e); }
}

// --- ROBUST HISTORY FETCHING ---
async function fetchDBHistory(address, bdtRate) {
    const tbody = document.getElementById("txTableBody");
    try {
        const res = await fetch(`${SERVER_URL}/getTransactions`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ address }) 
        });
        const data = await res.json();
        const allTxs = data.result || [];
        const myTxs = allTxs.filter(tx => tx.payerAddress && tx.payerAddress.toLowerCase() === address.toLowerCase());
        
        updateTotalPaid(myTxs, bdtRate);
        
        // 1. CLEAR LOADING SPINNER
        if(tbody) tbody.innerHTML = "";

        // 2. CHECK EMPTY
        if(myTxs.length === 0) {
            if(tbody) tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:40px; color:#9ca3af; font-size:0.95rem;">No payment history found.</td></tr>`;
            return;
        }

        // 3. RENDER IF DATA EXISTS
        renderHistory(myTxs, bdtRate);

    } catch (e) {
        console.error("History Error:", e);
        // 4. HANDLE ERRORS VISUALLY
        if(tbody) tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:40px; color:#ef4444;">Unable to load transactions. Check server.</td></tr>`;
    }
}

// === FIX: SAFELY HANDLE MISSING ELEMENT TO PREVENT CRASH ===
function updateTotalPaid(txs, bdtRate) {
    const totalEth = txs.reduce((sum, tx) => sum + parseFloat(tx.amountEth || 0), 0);
    const totalBdt = totalEth * bdtRate;
    
    // Safely get elements
    const elBDT = document.getElementById("totalPaidBDT"); 
    const elETH = document.getElementById("totalPaidETH"); 

    if(elBDT) {
        elBDT.textContent = `৳ ${totalBdt.toLocaleString('en-BD', { minimumFractionDigits: 2 })}`;
    }

    // Only try to set textContent if the element actually exists
    if(elETH) {
        document.getElementById("totalPaidETH").textContent = `${totalEth.toFixed(4)} ETH`;
    }
}

function renderHistory(txs, bdtRate) {
    const tbody = document.getElementById("txTableBody");
    if(!tbody) return;

    txs.forEach(tx => {
        const date = new Date(tx.timestamp).toLocaleString();
        const amtEth = parseFloat(tx.amountEth).toFixed(4);
        const amtBdt = (parseFloat(tx.amountEth) * bdtRate).toLocaleString('en-BD', { minimumFractionDigits: 2 });
        const shortHash = tx.txHash ? `${tx.txHash.slice(0,6)}...` : 'Unknown';
        const fullHash = tx.txHash || '#';

        const row = document.createElement("tr");
        row.innerHTML = `
            <td><a href="https://sepolia.etherscan.io/tx/${fullHash}" target="_blank" class="tx-hash">${shortHash}</a></td>
            <td>${date}</td>
            <td>
                <div style="font-weight:700; color:#1e3a8a;">৳ ${amtBdt}</div>
                <div style="font-size:12px; color:#6b7280;">${amtEth} ETH</div>
            </td>
            <td><span class="status-badge"><i class="fa-solid fa-check-circle"></i> Success</span></td>
        `;
        tbody.appendChild(row);
    });
}

async function handlePayTax(amountEth) {
    if (!amountEth || isNaN(amountEth) || amountEth <= 0) return alert("Invalid tax amount.");
    try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new ethers.Contract(TAX_CONTRACT_ADDRESS, TAX_CONTRACT_ABI, signer);

        if(!confirm(`Proceed payment of ${amountEth} ETH?`)) return;

        const tx = await contract.payTax({ value: ethers.parseEther(amountEth.toString()), gasLimit: 210000 });
        alert("Transaction Sent! Please wait...");
        await tx.wait(); 
        
        await fetch(`${SERVER_URL}/recordPayment`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: sessionStorage.getItem("username"), payerAddress: userAddress, amountEth: amountEth, txHash: tx.hash, timestamp: Date.now() })
        });
        
        alert("Tax Paid Successfully!");
        location.reload(); 
    } catch (err) { alert("Payment failed: " + err.message); }
}

function showStatus(el, msg, isError) { el.textContent = msg; el.className = isError ? "status error" : "status success"; }
function setLoading(btn, isLoading, text) { btn.disabled = isLoading; btn.textContent = text; }