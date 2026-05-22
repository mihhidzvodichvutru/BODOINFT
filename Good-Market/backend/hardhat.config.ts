// import { HardhatUserConfig } from "hardhat/config";
// import "@nomicfoundation/hardhat-toolbox";

// const config: HardhatUserConfig = {
//   solidity: {
//     version: "0.8.28", // Hoặc phiên bản khớp với file .sol của huynh
//     settings: {
//       evmVersion: "cancun" // Ép lò gạch chạy ở chế độ hiện đại nhất
//     }
//   }
// };

// export default config;
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

// Nạp biến môi trường từ file .env
dotenv.config();

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28", // Giữ nguyên phiên bản của huynh
    settings: {
      evmVersion: "cancun" // Ép lò gạch chạy ở chế độ hiện đại nhất
    }
  },
  networks: {
    // Mạng local để dev và test nhanh
    localhost: {
      url: "http://127.0.0.1:8545"
    },
    // Mạng Oasis Sapphire Testnet để chuẩn bị demo
    sapphire_testnet: {
      url: "https://testnet.sapphire.oasis.dev",
      // Dùng toán tử 3 ngôi để tránh TypeScript báo lỗi nếu chưa tạo file .env
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 23295
    }
  }
};

export default config;