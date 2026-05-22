import { ethers, Eip1193Provider, ContractTransactionResponse } from "ethers";
import MarketplaceABI from "../contracts/NFTMarketplace.json";
import NFT_ABI from "../contracts/BODOINFT.json";
import Addresses from "../contracts/addresses.json";

// Hàm ngủ
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Hàm retry với exponential backoff
const executeWithRetry = async <T>(fn: () => Promise<T>, maxRetries = 3, delay = 3000): Promise<T> => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("Too many errors") || errorMessage.includes("-32002") || errorMessage.includes("429")) {
        console.warn(`⏳ Bị Rate Limit! Thử lại lần ${i + 1}/${maxRetries}. Chờ ${delay / 1000} giây...`);
        await sleep(delay);
      } else {
        throw error;
      }
    }
  }
  throw new Error("❌ Thất bại: Vượt quá số lần thử lại tối đa cho phép đối với RPC.");
};

// ============================================================================
// 1. CẤU HÌNH NHÀ ĐÀI (RPC CHỈ ĐỌC)
// ============================================================================
const RPC_URL = "https://23295.rpc.thirdweb.com/";
export const readOnlyProvider = new ethers.JsonRpcProvider(RPC_URL);
readOnlyProvider.pollingInterval = 30000; 

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, callback: (...args: unknown[]) => void) => void;
    };
  }
}

// ============================================================================
// 2. LÒ BÁT QUÁI - NƠI LẤY CHỮ KÝ GIAO DỊCH
// ============================================================================
// ĐÃ SỬA: Dùng `unknown` để chiều lòng ESLint, sau đó ép kiểu `ethers.InterfaceAbi` bên trong
export const getContractWithSigner = async (contractAddress: string, abi: unknown): Promise<ethers.Contract> => {
  if (typeof window !== "undefined" && window.ethereum) {
    const provider = new ethers.BrowserProvider(window.ethereum, "any");
    provider.pollingInterval = 30000;
    
    const signer = await provider.getSigner();
    // Ép kiểu abi tại đây để không bị lỗi đỏ ts(2345)
    const contract = new ethers.Contract(contractAddress, abi as ethers.InterfaceAbi, signer);
    
    return new Proxy(contract, {
      get: (target: ethers.Contract, prop: string | symbol) => {
        const originalProperty = Reflect.get(target, prop);
        
        if (typeof prop === 'string' && typeof originalProperty === 'function') {
          return async (...args: unknown[]) => {
            // ĐÃ THÊM 'burn' vào danh sách tự động bơm gasLimit
            if (['mint', 'setApprovalForAll', 'listNFT', 'buyNFT', 'burn'].includes(prop)) {
              const lastArg = args[args.length - 1];
              
              if (typeof lastArg === 'object' && lastArg !== null && !Array.isArray(lastArg)) {
                const overrides = lastArg as Record<string, unknown>;
                if (!('gasLimit' in overrides)) {
                  overrides.gasLimit = 600000;
                }
              } else {
                args.push({ gasLimit: 600000 });
              }
            }
            return executeWithRetry(() => originalProperty.apply(target, args));
          };
        }
        return originalProperty;
      },
    }) as ethers.Contract;
  }
  throw new Error("Huynh chưa kết nối ví MetaMask!");
};

// ============================================================================
// 3. KẾT NỐI VÍ
// ============================================================================
export const connectWallet = async (): Promise<string | null> => {
  if (typeof window !== "undefined" && window.ethereum) {
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      return accounts[0] || null;
    } catch (error: unknown) {
      console.error("Ví từ chối kết nối:", error);
      return null;
    }
  }
  return null;
};

// ============================================================================
// 4. CHỐT ĐƠN (MUA NFT TỪ CHỢ)
// ============================================================================
export const buyMarketItem = async (itemId: number) => {
  try {
    console.log("👉 Đang tiến hành gọi hàm mua cho Item ID:", itemId);
    
    if (itemId === undefined || itemId === null || itemId <= 0 || isNaN(itemId)) {
      console.error("❌ LỖI NGHIÊM TRỌNG: Item ID không hợp lệ!", itemId);
      throw new Error(`Item ID truyền vào bị sai (Giá trị: ${itemId}).`);
    }

    const contract = await getContractWithSigner(Addresses.NFTMarketplace, MarketplaceABI.abi); 
    
    const totalPriceInWei: bigint = await contract.getTotalPrice(itemId);
    
    const transaction = (await contract.buyNFT(itemId, { value: totalPriceInWei })) as ContractTransactionResponse;
    console.log("⏳ Đang chờ thợ mỏ xác nhận giao dịch Mua...");
    
    const receipt = await executeWithRetry(() => transaction.wait(2));
    return receipt;
  } catch (error: unknown) {
    let errorMessage = "Giao dịch mua thất bại!";
    if (error instanceof Error) errorMessage = error.message;
    console.error("Chi tiết lỗi:", errorMessage);
    throw new Error(errorMessage);
  }
};

// ============================================================================
// 5. LIÊN HOÀN 3 CHIÊU: ĐÚC & NIÊM YẾT NFT LÊN CHỢ
// ============================================================================
export const createMarketItem = async (tokenURI: string, price: string) => {
  try {
    const nftContract = await getContractWithSigner(Addresses.BODOINFT, NFT_ABI.abi);
    const marketplaceContract = await getContractWithSigner(Addresses.NFTMarketplace, MarketplaceABI.abi);

    console.log("1. Đang đúc NFT... (Vui lòng đợi thợ mỏ xác nhận)");
    const mintTx = (await nftContract.mint(tokenURI)) as ContractTransactionResponse;
    const mintReceipt = await executeWithRetry(() => mintTx.wait(1));

    if (!mintReceipt) throw new Error("Giao dịch đúc thành công nhưng không có biên lai!");

    let tokenId: string | null = null;
    if (mintReceipt.logs) {
      for (const log of mintReceipt.logs) {
        try {
          const parsedLog = nftContract.interface.parseLog(log);
          if (parsedLog && parsedLog.name === "Transfer") {
            tokenId = parsedLog.args[2].toString(); 
            break;
          }
        } catch { continue; }
      }
    }

    if (tokenId === null) throw new Error("Đúc xong nhưng không lùng ra được Token ID từ Logs!");

    console.log(`2. Đang cấp quyền bán cho NFT ID: ${tokenId}...`);
    const approveTx = (await nftContract.setApprovalForAll(Addresses.NFTMarketplace, true)) as ContractTransactionResponse;
    await executeWithRetry(() => approveTx.wait(1));

    await sleep(3000);

    console.log("3. Đang đưa tác phẩm lên kệ chợ...");
    const priceInWei = ethers.parseEther(price.toString());
    
    const listTx = (await marketplaceContract.listNFT(Addresses.BODOINFT, tokenId, priceInWei)) as ContractTransactionResponse;
    await executeWithRetry(() => listTx.wait(1));

    console.log("✅ HOÀN TẤT LIÊN HOÀN 3 CHIÊU MƯỢT MÀ!");
    return listTx;

  } catch (error: unknown) {
    let errorMessage = "Lỗi khi đúc và đăng bán NFT!";
    if (error instanceof Error) errorMessage = error.message;
    console.error(errorMessage);
    throw new Error(errorMessage);
  }
};

// ============================================================================
// 6. TUYỆT KỸ: PHI TANG (XOÁ NFT KHỎI BLOCKCHAIN) - ĐÃ CÓ SẴN!
// ============================================================================
export const burnNFT = async (tokenId: number | string) => {
  try {
    console.log(`🔥 Đang vận công xoá NFT ID: ${tokenId}...`);
    
    if (tokenId === undefined || tokenId === null || tokenId === "") {
      console.error("❌ LỖI NGHIÊM TRỌNG: Token ID không hợp lệ!");
      throw new Error(`Token ID truyền vào bị sai (Giá trị: ${tokenId}).`);
    }

    const contract = await getContractWithSigner(Addresses.BODOINFT, NFT_ABI.abi); 
    
    const transaction = (await contract.burn(tokenId)) as ContractTransactionResponse;
    console.log("⏳ Đang chờ thợ mỏ xác nhận giao dịch phi tang...");
    
    const receipt = await executeWithRetry(() => transaction.wait(1));
    console.log("✅ ĐÃ XOÁ NFT THÀNH CÔNG VÀO HƯ VÔ!");
    
    return receipt;
  } catch (error: unknown) {
    let errorMessage = "Giao dịch xoá thất bại!";
    if (error instanceof Error) errorMessage = error.message;
    console.error("Chi tiết lỗi:", errorMessage);
    throw new Error(errorMessage);
  }
};