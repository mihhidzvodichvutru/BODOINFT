# BODOI NFT Marketplace

DApp chợ NFT: mint, niêm yết và mua bán token ERC-721 trên Oasis Sapphire Testnet. Metadata và media lưu trên IPFS (Pinata); metadata off-chain index qua Supabase.

## Mô tả

Dự án gồm hai phần:

| Thành phần | Vai trò |
|------------|---------|
| `backend/` | Smart Contract (Solidity), deploy bằng Hardhat |
| `frontend/` | Giao diện Next.js, tương tác on-chain qua ethers.js + MetaMask |

Hai hợp đồng chính:

| Contract | Chức năng |
|----------|-----------|
| `BODOINFT` | ERC-721: `mint(uri)`, `burn(tokenId)` |
| `NFTMarketplace` | `listNFT`, `buyNFT`, phí sàn 1% |

## Tính năng

**On-chain**
- Mint NFT với `tokenURI` trỏ IPFS
- Niêm yết: `setApprovalForAll` → `listNFT`
- Mua: `buyNFT` — chuyển token + phân phối phí
- `ReentrancyGuard` trên các hàm ghi state

**Off-chain**
- Upload ảnh / video / audio lên IPFS (Pinata)
- Index NFT, user, notification, comment trong Supabase
- Lọc theo loại media, tìm kiếm, thống kê
- Rate limit upload: 3 request/phút/IP

## Tech Stack

**Blockchain**
- Solidity `^0.8.20` / Hardhat config `0.8.28`
- Hardhat `^2.22.0`, `@nomicfoundation/hardhat-toolbox` `^5.0.0`
- OpenZeppelin Contracts `^5.0.2`
- ethers.js `^6.16.0`
- Mocha + Chai

**Frontend**
- Next.js `16.1.6` (App Router), React `19.2.3`, TypeScript `^5`
- Tailwind CSS `^4`
- lucide-react, react-hot-toast, embla-carousel-react

**Dịch vụ ngoài**
- Pinata — IPFS pinning
- Supabase — PostgreSQL
- MetaMask — ký giao dịch

## Deploy — Oasis Sapphire Testnet

Contract đã deploy. Địa chỉ trong `frontend/contracts/addresses.json`:

| Contract | Address |
|----------|---------|
| BODOINFT | `0x16ABccED54FE17E780ACF23c1D355fE7ada4183A` |
| NFTMarketplace | `0x7dCf70aEca76df0FFE7E0A6d237aa30793460353` |

| Thông số | Giá trị |
|----------|---------|
| Chain ID | `23295` |
| RPC (deploy) | `https://testnet.sapphire.oasis.dev` |
| RPC (frontend read-only) | `https://23295.rpc.thirdweb.com/` |
| Explorer | https://testnet.explorer.sapphire.oasis.dev/ |
| Native token | TEST |

Cấu hình MetaMask:

```
Network Name : Oasis Sapphire Testnet
RPC URL      : https://testnet.sapphire.oasis.dev
Chain ID     : 23295
Currency     : TEST
```

Cần TEST token từ Oasis faucet để gửi giao dịch.

## Cấu trúc thư mục

```
Good-Market/
├── backend/
│   ├── contracts/
│   │   ├── NFT.sol
│   │   └── Marketplace.sol
│   ├── scripts/deploy.ts
│   ├── test/Marketplace.test.ts
│   └── hardhat.config.ts
└── frontend/
    ├── app/
    ├── components/
    ├── lib/
    │   ├── web3.ts
    │   ├── supabase.ts
    │   └── constant.ts
    └── contracts/
        ├── addresses.json
        ├── BODOINFT.json
        └── NFTMarketplace.json
```

## Cài đặt

**Yêu cầu:** Node.js ≥ 18, pnpm, MetaMask, tài khoản Supabase và Pinata.

### Frontend

```bash
cd Good-Market/frontend
pnpm install
```

Tạo `frontend/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_KEY=<service-key>
PINATA_JWT=<jwt>
NEXT_PUBLIC_PINATA_GATEWAY=https://gateway.pinata.cloud
```

```bash
pnpm dev
```

Truy cập http://localhost:3000

### Backend (tùy chọn)

```bash
cd Good-Market/backend
npm install
npx hardhat test
```

Deploy lên testnet — tạo `backend/.env`:

```env
PRIVATE_KEY=<private-key>
```

```bash
npx hardhat run scripts/deploy.ts --network sapphire_testnet
```

Script `deploy.ts` cập nhật `addresses.json` và copy ABI sang `frontend/contracts/`.

## Luồng xử lý

```
Upload file → Pinata (IPFS) → metadata URI
  → mint() on-chain → approve → listNFT()
  → insert record Supabase
  → buyer: buyNFT() → chuyển TEST + NFT
```

## Test

```bash
cd Good-Market/backend
npx hardhat test
```

Coverage:
- Khởi tạo contract, `feePercent = 1`
- Mint → list → buy: chuyển ownership, phân phối phí
