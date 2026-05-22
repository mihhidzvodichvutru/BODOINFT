import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  console.log("🚀 Đang khởi tạo quá trình deploy lên mạng Sapphire...");

  // 1. Deploy Contract NFT
  const BODOINFT = await ethers.getContractFactory("BODOINFT");
  const bodoiNFT = await BODOINFT.deploy();
  await bodoiNFT.waitForDeployment();
  
  // LẤY ĐỊA CHỈ TRÊN ETHERS V6
  const nftAddress = await bodoiNFT.getAddress(); 
  console.log(`✅ BODOINFT deployed to: ${nftAddress}`);

  // 2. Deploy Contract Chợ (Marketplace) nếu có
  const NFTMarketplace = await ethers.getContractFactory("NFTMarketplace");
  const marketplace = await NFTMarketplace.deploy();
  await marketplace.waitForDeployment();
  const marketplaceAddress = await marketplace.getAddress();
  console.log(`✅ NFTMarketplace deployed to: ${marketplaceAddress}`);

  // ============================================================================
  // TUYỆT CHIÊU: TỰ ĐỘNG ĐÓNG GÓI SANG FRONTEND
  // ============================================================================
  
  // Xác định đường dẫn chuẩn tới thư mục chứa contract của frontend
  // (Huynh nhớ kiểm tra xem từ thư mục scripts/ đi ra ngoài bao nhiêu tầng nhé)
  const frontendContractsDir = path.join(__dirname, "../../frontend/contracts");

  // Nếu thư mục frontend/contracts chưa tồn tại thì tự tạo luôn
  if (!fs.existsSync(frontendContractsDir)) {
    fs.mkdirSync(frontendContractsDir, { recursive: true });
  }

  // A. CẬP NHẬT FILE ADDRESSES.JSON
  const addressesFilePath = path.join(frontendContractsDir, "addresses.json");
  const currentAddresses = {
    BODOINFT: nftAddress,
    NFTMarketplace: marketplaceAddress
  };
  
  fs.writeFileSync(
    addressesFilePath,
    JSON.stringify(currentAddresses, null, 2),
    "utf-8"
  );
  console.log("📂 Đã cập nhật xong địa chỉ mới vào file addresses.json của Frontend!");

  // B. TỰ ĐỘNG COPY LUÔN FILE ABI (.json) TỪ ARTIFACTS SANG FRONTEND
  // Copy ABI của BODOINFT
  const nftArtifactPath = path.join(__dirname, "../artifacts/contracts/BODOINFT.sol/BODOINFT.json");
  if (fs.existsSync(nftArtifactPath)) {
    fs.copyFileSync(nftArtifactPath, path.join(frontendContractsDir, "BODOINFT.json"));
    console.log("📝 Đã đồng bộ ABI của BODOINFT sang Frontend!");
  }

  // Copy ABI của NFTMarketplace
  const marketplaceArtifactPath = path.join(__dirname, "../artifacts/contracts/NFTMarketplace.sol/NFTMarketplace.json");
  if (fs.existsSync(marketplaceArtifactPath)) {
    fs.copyFileSync(marketplaceArtifactPath, path.join(frontendContractsDir, "NFTMarketplace.json"));
    console.log("📝 Đã đồng bộ ABI của NFTMarketplace sang Frontend!");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
  