"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase"; 
import { Copy, Check, Search, Filter, Grid, Image as ImageIcon, Video, Music, Loader2 } from "lucide-react";
import Addresses from "../../contracts/addresses.json";

// --- CÁC KHUÔN MẪU DỮ LIỆU ---

interface NFT {
  id: number;
  token_id?: number; // 👈 Thêm token_id để đồng bộ
  name: string;
  price: number;
  owner: string;
  creator: string;
  image: string;
  coverImage?: string;
  mediaType: "image" | "video" | "audio";
  contract_address?: string;
}

interface SupabaseNFTRow {
  id: number;
  token_id?: number;
  name?: string;
  price?: string | number;
  owner?: string;
  creator?: string;
  image: string;
  cover_image?: string;
  media_type?: "image" | "video" | "audio";
  contract_address?: string;
}

interface EthereumWindow {
  ethereum?: {
    request: (args: { method: string }) => Promise<string[]>;
  };
}

export default function ProfilePage() {
  const [currentAccount, setCurrentAccount] = useState<string>("");
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeTab, setActiveTab] = useState<"owned" | "created">("owned");
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  
  const [userMetadata, setUserMetadata] = useState({
    username: "Nghệ sĩ Ẩn danh",
    bio: "Chưa có tiểu sử.",
    avatar_url: ""
  });

  const resolveIpfsUrl = (url: string | undefined) => {
    if (!url) return "";
    if (url.startsWith("ipfs://")) {
      const gateway = process.env.NEXT_PUBLIC_PINATA_GATEWAY || "https://gateway.pinata.cloud";
      return url.replace("ipfs://", `${gateway}/ipfs/`);
    }
    return url;
  };

  // 1. Kết nối ví
  useEffect(() => {
    const checkWallet = async () => {
      if (typeof window !== "undefined") {
        const ethWindow = window as unknown as EthereumWindow;
        if (ethWindow.ethereum) {
          try {
            const accounts = await ethWindow.ethereum.request({ method: 'eth_accounts' });
            if (accounts && accounts.length > 0) {
              // Lưu ví dưới dạng chữ thường để so sánh chuẩn nhất
              setCurrentAccount(accounts[0].toLowerCase().trim());
            } else {
              setIsLoading(false); 
            }
          } catch (err) {
            console.error("Lỗi lấy thông tin ví:", err);
          }
        } else {
          setIsLoading(false);
        }
      }
    };
    checkWallet();
  }, []);

  // 2. Lấy dữ liệu Profile và NFT
  useEffect(() => {
    const fetchFullProfile = async () => {
      if (!currentAccount) return;
      setIsLoading(true);
      
      try {
        // Lấy thông tin user
        const { data: userData } = await supabase
          .from('users')
          .select('*')
          .ilike('wallet_address', currentAccount)
          .single();

        if (userData) {
          setUserMetadata({
            username: userData.username || "Nghệ sĩ Ẩn danh",
            bio: userData.bio || "Chưa có tiểu sử.",
            avatar_url: userData.avatar_url || ""
          });
        }

        // 🚀 CẢI TIẾN QUAN TRỌNG: Gỡ bỏ filter contract_address để hiện cả đồ cũ lẫn mới
        const { data: nftData, error } = await supabase
          .from('nfts')
          .select('*')
          // Dùng ilike để lọc không phân biệt hoa thường cho cả chủ sở hữu và người tạo
          .or(`owner.ilike.${currentAccount},creator.ilike.${currentAccount}`)
          .order('id', { ascending: false });

        if (error) throw error;

        if (nftData) {
          const formattedData = nftData.map((item: SupabaseNFTRow) => ({
            id: item.id,
            token_id: item.token_id,
            name: item.name || "Tác phẩm Ẩn danh", 
            price: parseFloat(String(item.price || 0)), 
            owner: (item.owner || "").toLowerCase().trim(),
            creator: (item.creator || item.owner || "").toLowerCase().trim(),
            image: item.image,
            coverImage: item.cover_image,
            mediaType: item.media_type || "image",
            contract_address: item.contract_address
          }));
          setNfts(formattedData);
        }
      } catch (err) {
        console.error("Lỗi fetch Profile:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchFullProfile();
  }, [currentAccount]);

  // 3. Phân loại Tabs
  const ownedNfts = nfts.filter(nft => nft.owner === currentAccount);
  const createdNfts = nfts.filter(nft => nft.creator === currentAccount);

  const totalOwnedValue = ownedNfts.reduce((sum, nft) => sum + nft.price, 0);
  const currentTabNfts = activeTab === "owned" ? ownedNfts : createdNfts;

  const displayNfts = currentTabNfts.filter(nft => 
    (nft.name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const copyToClipboard = () => {
    navigator.clipboard.writeText(currentAccount);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const generateAvatarGradient = (address: string) => {
    if (!address) return "linear-gradient(135deg, #1e3a8a, #3b82f6)";
    const color1 = `#${address.slice(2, 8)}`;
    const color2 = `#${address.slice(address.length - 6)}`;
    return `linear-gradient(135deg, ${color1}, ${color2})`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0e111a] flex flex-col items-center justify-center text-white">
        <Loader2 className="animate-spin text-blue-500 mb-4" size={40} />
        <p>Đang lục tìm bảo vật trong kho...</p>
      </div>
    );
  }

  if (!currentAccount) {
    return (
      <div className="min-h-screen bg-[#0e111a] text-white flex flex-col items-center justify-center p-4 text-center">
        <h1 className="text-3xl font-bold mb-2">Chưa nhận diện được ví</h1>
        <p className="text-gray-400 mb-8">Huynh hãy kết nối MetaMask để tiểu đệ mở kho đồ nhé!</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0e111a] text-white pb-20">
      
      {/* BANNER */}
      <div className="w-full h-64 md:h-80 relative bg-gray-800 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-900 via-purple-900 to-[#0e111a] opacity-80"></div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 relative">
        <div className="flex flex-col md:flex-row md:justify-between items-start">
          <div className="flex flex-col -mt-20 relative z-10 mb-6 md:mb-0">
            <div className="w-36 h-36 rounded-full border-4 border-[#0e111a] overflow-hidden bg-gray-800 shadow-2xl mb-4">
              {userMetadata.avatar_url ? (
                <img src={resolveIpfsUrl(userMetadata.avatar_url)} className="w-full h-full object-cover" alt="Avatar" />
              ) : (
                <div className="w-full h-full" style={{ background: generateAvatarGradient(currentAccount) }}></div>
              )}
            </div>
            
            <h1 className="text-3xl font-black text-white mb-2">{userMetadata.username}</h1>

            <div className="flex items-center gap-2 mb-4">
              <div className="flex items-center gap-2 bg-gray-800/60 rounded-full px-4 py-1.5 border border-gray-700/50 hover:bg-gray-700/60 cursor-pointer transition-colors" onClick={copyToClipboard}>
                <span className="font-mono text-gray-300 text-sm">
                  {currentAccount.slice(0, 6)}...{currentAccount.slice(-4)}
                </span>
                {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} className="text-gray-400" />}
              </div>
            </div>

            <p className="text-gray-400 max-w-lg leading-relaxed">{userMetadata.bio}</p>
          </div>

          <div className="flex gap-8 md:mt-6 bg-[#1a202c]/50 p-6 rounded-2xl border border-gray-800/50 backdrop-blur-sm">
            <div className="flex flex-col items-center md:items-start">
              <span className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">Tài sản sở hữu</span>
              <span className="text-2xl font-black text-white">{totalOwnedValue.toFixed(3)} ETH</span>
            </div>
          </div>
        </div>

        {/* TABS */}
        <div className="flex gap-6 border-b border-gray-800 mt-10">
          <button onClick={() => setActiveTab("owned")} className={`pb-4 font-bold text-lg transition-colors relative ${activeTab === "owned" ? "text-white" : "text-gray-500 hover:text-gray-300"}`}>
            Sở hữu <span className="ml-1.5 text-xs bg-gray-800 px-2 py-0.5 rounded-full">{ownedNfts.length}</span>
            {activeTab === "owned" && <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full"></div>}
          </button>
          
          <button onClick={() => setActiveTab("created")} className={`pb-4 font-bold text-lg transition-colors relative ${activeTab === "created" ? "text-white" : "text-gray-500 hover:text-gray-300"}`}>
            Đã tạo <span className="ml-1.5 text-xs bg-gray-800 px-2 py-0.5 rounded-full">{createdNfts.length}</span>
            {activeTab === "created" && <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500 rounded-t-full"></div>}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mt-8 mb-6">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
            <input 
              type="text" placeholder="Tìm kiếm tài sản..." value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1a202c] border border-gray-700 rounded-xl pl-12 pr-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
            />
          </div>
        </div>

        {/* NFT GRID */}
        {displayNfts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 border-2 border-dashed border-gray-800 rounded-3xl">
            <Grid size={48} className="text-gray-600 mb-4" />
            <h3 className="text-2xl font-bold text-gray-300 mb-2">Kho đồ trống trải quá!</h3>
            <p className="text-gray-500">Đúc thêm hoặc mua thêm đồ để lấp đầy kho nhé đại ca.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {displayNfts.map((nft) => (
              <Link href={`/explore/${nft.id}`} key={nft.id} className="group flex flex-col rounded-2xl bg-[#1a202c] border border-gray-800 hover:border-gray-400 overflow-hidden transition-all duration-300 hover:-translate-y-1">
                <div className="aspect-square bg-gray-800 relative overflow-hidden flex items-center justify-center">
                  {nft.mediaType === "image" && <img src={resolveIpfsUrl(nft.image)} alt={nft.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />}
                  {(nft.mediaType === "video" || nft.mediaType === "audio") && (
                    <div className="w-full h-full bg-gray-900 flex items-center justify-center relative">
                      {nft.coverImage ? <img src={resolveIpfsUrl(nft.coverImage)} className="w-full h-full object-cover" /> : <Music size={40} className="text-blue-500/30" />}
                    </div>
                  )}
                  {/* Badge nhận diện đồ cũ/mới để huynh dễ phân biệt */}
                  {nft.contract_address?.toLowerCase() !== Addresses.NFTMarketplace.toLowerCase() && (
                    <div className="absolute bottom-2 left-2 bg-amber-500/80 text-[10px] font-bold px-2 py-1 rounded text-white backdrop-blur-sm">LEGACY</div>
                  )}
                </div>
                
                <div className="p-4 flex flex-col flex-grow">
                  <h3 className="font-bold text-white group-hover:text-blue-400 transition-colors line-clamp-1 mb-3">{nft.name}</h3>
                  <div className="mt-auto flex justify-between items-center border-t border-gray-800 pt-3">
                    <div className="flex flex-col">
                      <span className="text-xs text-gray-500 mb-0.5">Giá</span>
                      <span className="font-bold text-white text-sm flex items-center gap-1"> 
                        <span className="text-blue-500">♦</span> {nft.price.toFixed(3)}
                      </span>
                    </div>
                    <span className="text-[10px] bg-gray-800 px-2 py-1 rounded-lg text-gray-400">ID: {nft.token_id || nft.id}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}