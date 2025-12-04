import hardhat from "hardhat";
const { ethers } = hardhat;

async function main() {
  console.log("🚀 Deploying TaxPayment contract...");

  const treasuryAddress = process.env.GOVERNMENT_WALLET_ADDRESS;

  if (!treasuryAddress) {
    throw new Error("❌ GOVERNMENT_WALLET_ADDRESS not found in .env");
  }

  console.log("Government Treasury Address:", treasuryAddress);

  const TaxPayment = await ethers.getContractFactory("TaxPayment");

  const contract = await TaxPayment.deploy(treasuryAddress);

  console.log("⏳ Waiting for deployment...");
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("✅ Contract Deployed Successfully!");
  console.log("📌 Contract Address:", address);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment error:", error);
    process.exit(1);
  });
