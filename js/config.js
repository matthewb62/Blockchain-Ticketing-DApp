// =============================================================================
//  config.js — Single source of truth for TicketToken DApp
//  All four pages import from this file. Nothing else in the project should
//  hardcode the contract address, ABI, or network constants.
// =============================================================================

// -----------------------------------------------------------------------------
//  Network Configuration
// -----------------------------------------------------------------------------
export const CHAIN_ID = 11155111; // Sepolia testnet

export const SEPOLIA_RPC_URL = "https://rpc.sepolia.org";

// -----------------------------------------------------------------------------
//  Contract Configuration
// -----------------------------------------------------------------------------
export const CONTRACT_ADDRESS = "0x2dEe3637981eF907C78837e7ec1DCefEC1D7D3C4";

// Ticket price as deployed to Sepolia — 0.01 ETH per ticket in wei.
// This constant is used by formatTicketPrice() and as a UI fallback.
// The live value is always fetched from the contract via ticketPrice() —
// this constant must be updated here if the owner calls setTicketPrice().
export const DEPLOYED_TICKET_PRICE_WEI = "10000000000000000";

// -----------------------------------------------------------------------------
//  Contract ABI
//  Copied from Remix compiler output → paste into contracts/TicketToken_ABI.json
//  and mirrored here so all pages have a single import point.
// -----------------------------------------------------------------------------
export const CONTRACT_ABI = [

  // --- ERC-20 State Variables (public getters) ---
  {
    "inputs": [],
    "name": "name",
    "outputs": [{ "internalType": "string", "name": "", "type": "string" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "symbol",
    "outputs": [{ "internalType": "string", "name": "", "type": "string" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "decimals",
    "outputs": [{ "internalType": "uint8", "name": "", "type": "uint8" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "ticketPrice",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "MAX_PER_PURCHASE",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },

  // --- ERC-20 Standard Functions ---
  {
    "inputs": [],
    "name": "totalSupply",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "address", "name": "account", "type": "address" }],
    "name": "balanceOf",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "to",     "type": "address" },
      { "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "transfer",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "tokenOwner", "type": "address" },
      { "internalType": "address", "name": "spender",    "type": "address" }
    ],
    "name": "allowance",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "spender", "type": "address" },
      { "internalType": "uint256", "name": "amount",  "type": "uint256" }
    ],
    "name": "approve",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "from",   "type": "address" },
      { "internalType": "address", "name": "to",     "type": "address" },
      { "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "transferFrom",
    "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },

  // --- Ticket Purchase Extension ---
  {
    "inputs": [{ "internalType": "uint256", "name": "amount", "type": "uint256" }],
    "name": "buyTicket",
    "outputs": [],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [{ "internalType": "uint256", "name": "newPriceWei", "type": "uint256" }],
    "name": "setTicketPrice",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "ownerWithdraw",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },

  // --- ERC-20 Events ---
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "address", "name": "from",  "type": "address" },
      { "indexed": true,  "internalType": "address", "name": "to",    "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "value", "type": "uint256" }
    ],
    "name": "Transfer",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "address", "name": "owner",   "type": "address" },
      { "indexed": true,  "internalType": "address", "name": "spender", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "value",   "type": "uint256" }
    ],
    "name": "Approval",
    "type": "event"
  },

  // --- Custom Events ---
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "address", "name": "buyer",     "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount",    "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "totalCost", "type": "uint256" }
    ],
    "name": "TicketPurchased",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": false, "internalType": "uint256", "name": "oldPrice", "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "newPrice", "type": "uint256" }
    ],
    "name": "TicketPriceUpdated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true,  "internalType": "address", "name": "to",     "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "OwnerWithdrawal",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": false, "internalType": "uint256", "name": "amount", "type": "uint256" }
    ],
    "name": "WithdrawCompleted",
    "type": "event"
  },

  // --- Custom Errors ---
  { "inputs": [],                                                                                      "name": "NotOwner",                    "type": "error" },
  { "inputs": [],                                                                                      "name": "ZeroAmount",                  "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "sent",      "type": "uint256" },
               { "internalType": "uint256", "name": "required",  "type": "uint256" }],                "name": "IncorrectPayment",            "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "available", "type": "uint256" },
               { "internalType": "uint256", "name": "requested", "type": "uint256" }],                "name": "InsufficientContractBalance", "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "available", "type": "uint256" },
               { "internalType": "uint256", "name": "requested", "type": "uint256" }],                "name": "InsufficientBalance",         "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "available", "type": "uint256" },
               { "internalType": "uint256", "name": "requested", "type": "uint256" }],                "name": "InsufficientAllowance",       "type": "error" },
  { "inputs": [],                                                                                      "name": "InvalidRecipient",            "type": "error" },
  { "inputs": [],                                                                                      "name": "TransferToContractNotAllowed","type": "error" },
  { "inputs": [],                                                                                      "name": "WithdrawFailed",              "type": "error" },
  { "inputs": [],                                                                                      "name": "ReentrantCall",               "type": "error" },
  { "inputs": [],                                                                                      "name": "PriceNotSet",                 "type": "error" },
  { "inputs": [{ "internalType": "uint256", "name": "requested", "type": "uint256" },
               { "internalType": "uint256", "name": "maximum",   "type": "uint256" }],                "name": "ExceedsMaxPerPurchase",       "type": "error" }
];

// -----------------------------------------------------------------------------
//  Helpers
// -----------------------------------------------------------------------------

/**
 * getContract(signerOrProvider)
 *
 * Instantiates and returns an ethers.Contract bound to the deployed TicketToken
 * contract. Accepts either a read-only provider or a MetaMask signer so the same
 * helper works in every context across all four pages.
 *
 * Usage:
 *   // Read-only (balance.js — no MetaMask required):
 *   const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL);
 *   const contract = getContract(provider);
 *   const supply   = await contract.totalSupply();
 *
 *   // With signer (purchase.js / transfer.js — MetaMask required):
 *   const provider = new ethers.BrowserProvider(window.ethereum);
 *   const signer   = await provider.getSigner();
 *   const contract = getContract(signer);
 *   await contract.buyTicket(amount, { value: totalCost });
 *
 * @param   {ethers.Provider|ethers.Signer} signerOrProvider
 * @returns {ethers.Contract}
 */
export function getContract(signerOrProvider) {
  return new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signerOrProvider);
}

/**
 * formatTicketPrice(weiValue)
 *
 * Converts a raw wei BigInt or string into a human-readable ETH string.
 * Used by the UI to display the current ticket price without importing ethers.js
 * directly into config.js (keeping this file framework-agnostic).
 *
 * Conversion: 1 ETH = 10^18 wei  →  ETH = wei / 1_000_000_000_000_000_000
 *
 * Examples:
 *   formatTicketPrice(10000000000000000n)  →  "0.01 ETH"
 *   formatTicketPrice("5000000000000000")  →  "0.005 ETH"
 *   formatTicketPrice(1000000000000000000n) →  "1.0 ETH"
 *
 * @param   {BigInt|string|number} weiValue  Raw wei value from contract call
 * @returns {string}                         Human-readable ETH string e.g. "0.01 ETH"
 */
export function formatTicketPrice(weiValue) {
  const WEI_PER_ETH = 1_000_000_000_000_000_000n;
  const wei = BigInt(weiValue);

  // Integer part
  const ethWhole = wei / WEI_PER_ETH;

  // Fractional part — pad to 18 digits, then trim trailing zeros (min 2 kept)
  const remainder  = wei % WEI_PER_ETH;
  const fracString = remainder.toString().padStart(18, "0");
  const trimmed    = fracString.replace(/0+$/, "") || "0";

  // Keep at least 2 decimal places for readability (e.g. "0.01" not "0.1")
  const fraction   = trimmed.length < 2 ? trimmed.padEnd(2, "0") : trimmed;

  return `${ethWhole}.${fraction} ETH`;
}