"use client";

import { useState, useEffect, use, useRef } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { buyMarketItem } from "../../../lib/web3";
import Addresses from "../../../contracts/addresses.json"; 
import { 
  ArrowLeft, Loader2, DollarSign, Music, Play, Pause, Send, MessageSquare 
} from "lucide-react";
import toast from 'react-hot-toast';
import { useRouter } from "next/navigation";

// --- ĐỊNH NGHĨA KHUÔN MẪU DỮ LIỆU ---
interface NFTItem {
  id: number;
  token_id: number; 
  contract_address: string; 
  name: string;
  description: string;
  price: string | number;
  owner: string;
  creator: string;
  creatorName: string;
  image: string;
  cover_image?: string;
  media_type: "image" | "video" | "audio";
  sold?: boolean;
}

interface CommentItem {
  id: number;
  nft_id: number;
  wallet_address: string;
  content: string;
  created_at: string;
  username?: string; // 👈 THÊM: Tên nghệ danh nếu có đặt
}

// --- GIẢI MÃ LINK IPFS ---
const resolveIpfsUrl = (url: string | undefined) => {
  if (!url) return "";
  if (url.startsWith("ipfs://")) {
    const gateway = process.env.NEXT_PUBLIC_PINATA_GATEWAY || "https://gateway.pinata.cloud";
    return url.replace("ipfs://", `${gateway}/ipfs/`);
  }
  return url; 
};

// --- HÀM TẠO AVATAR TỰ ĐỘNG ---
const generateAvatarGradient = (address: string) => {
  if (!address) return "linear-gradient(135deg, #1e3a8a, #3b82f6)";
  const color1 = `#${address.slice(2, 8)}`;
  const color2 = `#${address.slice(address.length - 6)}`;
  return `linear-gradient(135deg, ${color1}, ${color2})`;
};

// --- TRÌNH PHÁT NHẠC CUSTOM ---
function AudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.onloadedmetadata = () => setDuration(audio.duration);
    audio.ontimeupdate = () => setCurrentTime(audio.currentTime);
    audio.onended = () => { setIsPlaying(false); setCurrentTime(0); };
    return () => audio.pause();
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) { audio.pause(); setIsPlaying(false); } 
    else { audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false)); }
  };

  return (
    <div className="bg-gray-800 p-6 rounded-3xl border border-gray-700 flex flex-col gap-4 shadow-xl">
      <audio ref={audioRef} src={src} />
      <div className="flex items-center gap-4">
        <button onClick={togglePlay} className="w-12 h-12 rounded-full bg-blue-600 hover:bg-blue-500 flex items-center justify-center transition-all">
          {isPlaying ? <Pause className="fill-white text-white" size={24}/> : <Play className="fill-white text-white" size={24}/>}
        </button>
        <input type="range" min="0" max={duration} value={currentTime} onChange={(e) => {if(audioRef.current) audioRef.current.currentTime = Number(e.target.value)}} className="flex-grow h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-blue-500" />
      </div>
    </div>
  );
}

export default function NFTDetails({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;
  const router = useRouter();

  const [nft, setNft] = useState<NFTItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBuying, setIsBuying] = useState(false);
  const [currentAccount, setCurrentAccount] = useState<string | null>(null);
  
  // States cho Bình luận
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [newComment, setNewComment] = useState("");
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  useEffect(() => {
    const checkWallet = async () => {
      if (typeof window !== "undefined" && window.ethereum) {
        const accounts = await window.ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) setCurrentAccount(accounts[0].toLowerCase());
      }
    };
    checkWallet();
  }, []);

  // Kéo dữ liệu NFT và Bình luận cũ kèm khớp danh tính Username
  useEffect(() => {
    const fetchNFTAndComments = async () => {
      setIsLoading(true);
      try {
        const { data: nftData } = await supabase.from('nfts').select('*').eq('id', id).single();
        if (nftData) {
          const creatorAddress = nftData.creator || nftData.owner;
          const { data: userData } = await supabase.from('users').select('username').ilike('wallet_address', creatorAddress).single();
          setNft({ ...nftData, creatorName: userData?.username || "Nghệ sĩ Ẩn danh" });
        }

        // 1. Lấy bình luận cũ
        const { data: commentsData } = await supabase
          .from('comments')
          .select('*')
          .eq('nft_id', id)
          .order('created_at', { ascending: true });
        
        if (commentsData && commentsData.length > 0) {
          // Lấy danh sách ví độc nhất đã bình luận
          const uniqueAddresses = Array.from(new Set(commentsData.map(c => c.wallet_address.toLowerCase())));
          
          // Khảo sát bảng users để lấy danh sách tên tương ứng
          const { data: usersData } = await supabase
            .from('users')
            .select('wallet_address, username')
            .in('wallet_address', uniqueAddresses);
            
          // Tạo một tấm bản đồ ánh xạ [ví]: tên_người_dùng
          const userMap: Record<string, string> = {};
          usersData?.forEach(u => {
            if (u.wallet_address && u.username) {
              userMap[u.wallet_address.toLowerCase()] = u.username;
            }
          });

          // Trộn tên thật vào từng dòng bình luận
          const formattedComments = commentsData.map(c => ({
            ...c,
            username: userMap[c.wallet_address.toLowerCase()] || ""
          }));
          
          setComments(formattedComments);
        } else {
          setComments([]);
        }

      } catch (err) { console.error(err); } finally { setIsLoading(false); }
    };
    fetchNFTAndComments();
  }, [id]);

  // 🚀 LẮNG NGHE REAL-TIME TỪ SUPABASE (ĐÃ ĐỘ LẠI ĐỂ ĐỌC ĐƯỢC USERNAME MỚI TINH)
  useEffect(() => {
    const channel = supabase
      .channel('realtime-comments')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'comments' },
        async (payload) => {
          if (payload.new.nft_id === Number(id)) {
            try {
              // Đi tìm danh tính của kẻ vừa gõ bình luận xem có tên không
              const { data: uData } = await supabase
                .from('users')
                .select('username')
                .ilike('wallet_address', payload.new.wallet_address)
                .maybeSingle();
              
              const newCommentWithUser = {
                ...payload.new,
                username: uData?.username || ""
              };
              setComments((current) => [...current, newCommentWithUser as CommentItem]);
            } catch (err) {
              console.error(err);
              setComments((current) => [...current, payload.new as CommentItem]);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  // HÀM GỬI BÌNH LUẬN
  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAccount) {
      toast.error("Huynh phải kết nối ví để chém gió!");
      return;
    }
    if (!newComment.trim()) return;

    setIsSubmittingComment(true);
    try {
      const { error } = await supabase.from('comments').insert([{
        nft_id: id,
        wallet_address: currentAccount.toLowerCase(),
        content: newComment.trim()
      }]);

      if (error) throw error;
      setNewComment(""); 
    } catch (error) {
      console.error(error);
      toast.error("Gửi bình luận thất bại!");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleBuyNFT = async () => {
    if (!nft) return;
    if (!currentAccount) {
      toast.error("Vui lòng kết nối ví MetaMask trước khi mua!");
      return;
    }

    setIsBuying(true);
    const loadingToast = toast.loading("⏳ Đang gọi MetaMask để chốt đơn...");
    try {
      const blockchainId = nft.token_id;
      await buyMarketItem(blockchainId);

      const { error: updateError } = await supabase
        .from('nfts')
        .update({ owner: currentAccount, sold: true })
        .eq('id', nft.id);

      if (!updateError) {
        await supabase.from('notifications').insert([{
          wallet_address: currentAccount.toLowerCase(),
          title: "Giao dịch thành công",
          message: `Đại ca đã mua tác phẩm "${nft.name}".`,
          amount: Number(nft.price),
          type: "expense"
        }]);

        await supabase.from('notifications').insert([{
          wallet_address: nft.owner.toLowerCase(),
          title: "Chốt đơn thành công! 💰",
          message: `Tác phẩm "${nft.name}" của huynh đã có người mua.`,
          amount: Number(nft.price),
          type: "income"
        }]);
      }

      if (updateError) {
        toast.success("Mua thành công nhưng lỗi hiển thị!", { id: loadingToast });
      } else {
        toast.success("🎉 Chốt đơn thành công!", { id: loadingToast });
      }
      setTimeout(() => router.push('/profile'), 2000);

    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Giao dịch thất bại";
      toast.error(errorMessage, { id: loadingToast });
    } finally { setIsBuying(false); }
  };

  const isSold = nft?.sold === true;
  const isWrongContract = !nft?.contract_address || nft.contract_address.toLowerCase() !== Addresses.NFTMarketplace.toLowerCase();
  const isDisabled = isSold || isWrongContract;

  if (isLoading) return <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white"><Loader2 className="animate-spin mr-2" /> Đang tải...</div>;
  if (!nft) return <div className="text-white text-center py-20">Không tìm thấy tác phẩm!</div>;

  return (
    <div className="min-h-screen bg-gray-900 text-white py-8 px-4 md:px-8">
      <div className="max-w-7xl mx-auto">
        <button onClick={() => router.back()} className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-8 transition-colors">
          <ArrowLeft size={20} /> Quay lại
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-12">
          {/* KHU VỰC MEDIA */}
          <div className="relative aspect-square rounded-3xl bg-gray-800 border border-gray-700 overflow-hidden flex items-center justify-center shadow-2xl">
            {nft.media_type === "image" && <img src={resolveIpfsUrl(nft.image)} className="w-full h-full object-cover" />}
            {nft.media_type === "video" && <video src={resolveIpfsUrl(nft.image)} autoPlay muted loop playsInline className="w-full h-full object-contain bg-black" poster={resolveIpfsUrl(nft.cover_image)} />}
            {nft.media_type === "audio" && (
              <div className="w-full h-full flex items-center justify-center bg-gray-950">
                {nft.cover_image ? <img src={resolveIpfsUrl(nft.cover_image)} className="w-full h-full object-cover opacity-50" /> : <Music size={100} className="text-blue-500/20" />}
              </div>
            )}
          </div>

          {/* KHU VỰC THÔNG TIN */}
          <div className="flex flex-col space-y-8">
            <div>
              <h1 className="text-4xl font-extrabold mb-4">{nft.name}</h1>
              <p className="text-blue-400 font-bold mb-6">Tạo bởi {nft.creatorName}</p>
              <div className="p-4 bg-gray-800/50 rounded-2xl border border-gray-700">
                <p className="text-xs text-gray-500 uppercase">Chủ sở hữu</p>
                <p className="text-sm font-mono text-blue-400">{nft.owner.slice(0, 6)}...{nft.owner.slice(-4)}</p>
              </div>
            </div>

            {nft.media_type === "audio" && <AudioPlayer src={resolveIpfsUrl(nft.image)} />}

            <div className="bg-gray-800/30 p-6 rounded-2xl border border-gray-700">
              <h3 className="text-lg font-bold mb-3 text-gray-300">Blockchain ID: {nft.token_id || "Chưa đồng bộ"}</h3>
              <p className="text-gray-400 whitespace-pre-wrap">{nft.description || "Chưa có mô tả."}</p>
            </div>

            <div className="bg-gray-800 p-8 rounded-3xl border border-gray-700 shadow-xl">
              <p className="text-sm text-gray-400 mb-2">Giá niêm yết</p>
              <div className="text-5xl font-extrabold mb-8">♦ {Number(nft.price).toFixed(3)} <span className="text-xl text-gray-500">ETH</span></div>
              
              {isDisabled ? (
                <div className="w-full p-4 rounded-xl bg-gray-700 border border-gray-600 text-gray-400 text-center font-bold">
                   {isSold ? "Tác phẩm đã có chủ (Khế ước cũ)" : "Tác phẩm kỷ niệm (Khế ước cũ)"}
                </div>
              ) : currentAccount === nft.owner.toLowerCase() ? (
                <button className="w-full py-4 rounded-xl font-bold bg-blue-600/20 text-blue-400 border border-blue-500/30 cursor-not-allowed">
                  Đại ca đang sở hữu tác phẩm này
                </button>
              ) : (
                <button 
                  onClick={handleBuyNFT}
                  disabled={isBuying}
                  className="flex items-center justify-center gap-3 w-full py-4 rounded-xl font-bold text-lg text-white bg-linear-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 transition-all disabled:opacity-50 shadow-lg shadow-blue-500/20"
                >
                  <DollarSign size={20} /> {isBuying ? "Đang giao dịch..." : "Mua ngay"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* TRÀ QUÁN BÌNH LUẬN (ĐÃ FIX LOGIC HIỂN THỊ TÊN) */}
        <div className="mt-16 bg-gray-800/30 p-6 md:p-10 rounded-3xl border border-gray-800">
          <h2 className="text-2xl font-bold mb-8 flex items-center gap-3">
            <MessageSquare className="text-blue-400" /> Trà quán luận bàn
          </h2>

          <div className="space-y-6 mb-8 max-h-[500px] overflow-y-auto pr-2">
            {comments.length === 0 ? (
              <p className="text-center text-gray-500 py-10">Chưa có vị đạo hữu nào để lại bút tích. Hãy là người đầu tiên!</p>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className="flex gap-4 p-4 rounded-2xl bg-[#1a202c] border border-gray-800">
                  <div 
                    className="w-10 h-10 rounded-full shrink-0 shadow-inner"
                    style={{ background: generateAvatarGradient(comment.wallet_address) }}
                  ></div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      {/* 🚀 ĐÃ SỬA: Ưu tiên hiện username, không có mới hiện dạng ví thu gọn */}
                      <span className={`text-sm font-bold ${comment.username ? 'text-purple-400 font-sans' : 'text-blue-400 font-mono'}`}>
                        {comment.username ? comment.username : `${comment.wallet_address.slice(0, 6)}...${comment.wallet_address.slice(-4)}`}
                      </span>
                      <span className="text-[10px] text-gray-500">
                        {new Date(comment.created_at).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <p className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed">{comment.content}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendComment} className="relative">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={currentAccount ? "Phát biểu ý kiến của đại ca về tác phẩm này..." : "Vui lòng kết nối MetaMask để bình luận..."}
              disabled={!currentAccount || isSubmittingComment}
              className="w-full bg-gray-900 border border-gray-700 rounded-2xl p-5 pr-16 text-white focus:border-blue-500 outline-none resize-none disabled:opacity-50"
              rows={3}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendComment(e);
                }
              }}
            />
            <button
              type="submit"
              disabled={!currentAccount || !newComment.trim() || isSubmittingComment}
              className="absolute bottom-4 right-4 bg-blue-600 p-3 rounded-xl hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 transition-colors"
              title="Gửi (Enter)"
            >
              {isSubmittingComment ? <Loader2 size={20} className="animate-spin text-white" /> : <Send size={20} className="text-white" />}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}