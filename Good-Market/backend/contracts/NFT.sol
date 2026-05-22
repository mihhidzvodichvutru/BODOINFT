// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol"; 

contract BODOINFT is ERC721, ERC721URIStorage, ERC721Burnable { 
    uint256 private _nextTokenId;
    
    constructor() ERC721("BODOI NFT", "BFT") {}

    function mint(string memory uri) public returns (uint256) {
        uint256 tokenId = _nextTokenId++;
        
        _mint(msg.sender, tokenId); 
        _setTokenURI(tokenId, uri); 
        
        return tokenId;
    }
    
    // --- CÁC HÀM OVERRIDE ĐỂ SỬA LỖI ĐA KẾ THỪA ---

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}