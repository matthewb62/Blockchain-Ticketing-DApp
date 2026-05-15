// =============================================================================
//  utils.js — Shared helpers for the TicketToken DApp
//  Imported by: check-balance.html, purchase-ticket.html, transfer-tokens.html
//  Not required by: create-wallet.html (no MetaMask dependency)
// =============================================================================

import { CHAIN_ID } from "./config.js";

// -----------------------------------------------------------------------------
//  Network constants
// -----------------------------------------------------------------------------
const SEPOLIA_CHAIN_HEX = "0x" + CHAIN_ID.toString(16); // "0xaa36a7"
const NETWORK_NAME      = "Sepolia";

// -----------------------------------------------------------------------------
//  1. connectMetaMask()
// -----------------------------------------------------------------------------

/**
 * Detects MetaMask, requests account access, and verifies the connected network
 * is Sepolia. Returns an ethers.js Signer on success.
 *
 * Failure states handled with human-readable messages:
 *   - MetaMask not installed
 *   - User rejected the connection request (EIP-1193 code 4001)
 *   - Wrong network connected (not Sepolia)
 *   - Any unexpected error during connection
 *
 * @returns {Promise<ethers.Signer>}
 * @throws  {Error} with a human-readable message — never a raw ethers/provider error
 */
export async function connectMetaMask() {
  // --- Check MetaMask is installed ---
  if (typeof window.ethereum === "undefined") {
    throw new Error(
      "MetaMask is not installed. Please install the MetaMask browser extension and refresh the page."
    );
  }

  let provider;
  let signer;

  try {
    // Request account access — triggers the MetaMask connection popup
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer   = await provider.getSigner();
  } catch (err) {
    // EIP-1193: user rejected the request
    if (err.code === 4001 || err?.info?.error?.code === 4001) {
      throw new Error(
        "Connection rejected. Please accept the MetaMask connection request to continue."
      );
    }
    // Anything else during connection
    throw new Error(
      "Failed to connect to MetaMask. Please unlock MetaMask and try again."
    );
  }

  // --- Verify network is Sepolia ---
  let network;
  try {
    network = await provider.getNetwork();
  } catch {
    throw new Error(
      "Could not detect the connected network. Please ensure MetaMask is unlocked and try again."
    );
  }

  // network.chainId is a BigInt in ethers v6
  if (network.chainId !== BigInt(CHAIN_ID)) {
    throw new Error(
      `Wrong network detected. This app requires ${NETWORK_NAME} (chain ID ${CHAIN_ID}). ` +
      `Please switch your MetaMask network to ${NETWORK_NAME} and try again.`
    );
  }

  return signer;
}

// -----------------------------------------------------------------------------
//  2. displayError()
// -----------------------------------------------------------------------------

/**
 * Writes a user-friendly error message to a named DOM element.
 * Clears any existing success message in the same element first.
 * Never exposes raw ethers.js error objects or blockchain error strings.
 *
 * The target element should have:
 *   - A visible style (e.g. display:block) set by this function via CSS class
 *   - class="status-message" in the HTML for base styling
 *
 * @param {string} elementId  The id of the DOM element to write to
 * @param {string} message    Human-readable error string to display
 */
export function displayError(elementId, message) {
  const el = document.getElementById(elementId);
  if (!el) {
    console.warn(`displayError: element #${elementId} not found in DOM`);
    return;
  }

  el.textContent        = message;
  el.className          = "status-message status-error";
  el.style.display      = "block";
  el.setAttribute("role", "alert"); // accessibility: announce to screen readers
}

// -----------------------------------------------------------------------------
//  3. displaySuccess()
// -----------------------------------------------------------------------------

/**
 * Writes a user-friendly success message to a named DOM element.
 * Clears any existing error message in the same element first.
 *
 * @param {string} elementId  The id of the DOM element to write to
 * @param {string} message    Human-readable success string to display
 */
export function displaySuccess(elementId, message) {
  const el = document.getElementById(elementId);
  if (!el) {
    console.warn(`displaySuccess: element #${elementId} not found in DOM`);
    return;
  }

  el.textContent        = message;
  el.className          = "status-message status-success";
  el.style.display      = "block";
  el.setAttribute("role", "status"); // accessibility: polite announcement
}

// -----------------------------------------------------------------------------
//  4. formatAddress()
// -----------------------------------------------------------------------------

/**
 * Shortens a full 0x Ethereum address to a display-friendly format.
 *
 * Format: 0x{first4}...{last4}
 * Example: "0x1234567890abcdef1234567890abcdef12345678"
 *       →  "0x1234...5678"
 *
 * Falls back gracefully if input is null, undefined, or too short.
 *
 * @param   {string} address  Full 0x Ethereum address
 * @returns {string}          Shortened address, or the original if invalid
 */
export function formatAddress(address) {
  if (!address || typeof address !== "string") {
    return "Invalid address";
  }

  const cleaned = address.trim();

  // A full Ethereum address is 42 characters (0x + 40 hex chars)
  if (cleaned.length < 10) {
    return cleaned; // too short to shorten — return as-is
  }

  return `${cleaned.slice(0, 6)}...${cleaned.slice(-4)}`;
}

// -----------------------------------------------------------------------------
//  5. getEtherscanLink()
// -----------------------------------------------------------------------------

/**
 * Returns a full Sepolia Etherscan URL for a given transaction hash.
 *
 * Example: getEtherscanLink("0xabc...123")
 *       →  "https://sepolia.etherscan.io/tx/0xabc...123"
 *
 * @param   {string} txHash  Full 0x transaction hash
 * @returns {string}         Sepolia Etherscan URL for the transaction
 */
export function getEtherscanLink(txHash) {
  if (!txHash || typeof txHash !== "string") {
    return "https://sepolia.etherscan.io"; // fallback to explorer root
  }

  return `https://sepolia.etherscan.io/tx/${txHash.trim()}`;
}

// -----------------------------------------------------------------------------
//  6. parseTransactionError()
// -----------------------------------------------------------------------------

/**
 * Translation table mapping TicketToken custom error names to plain-English
 * user-facing messages. Args from the revert are interpolated where available.
 *
 * Matches every custom error defined in TicketToken.sol.
 */
const CUSTOM_ERROR_MESSAGES = {

  // Triggered by buyTicket() when msg.value !== ticketPrice * amount
  IncorrectPayment: (args) => {
    if (args && args.length >= 2) {
      return `Incorrect ETH amount sent. You sent ${args[0]} wei but ${args[1]} wei was required. ` +
             `Please do not modify the transaction value manually.`;
    }
    return "Incorrect ETH amount sent. The value must match exactly ticketPrice × quantity.";
  },

  // Triggered by buyTicket() when contract holds fewer tokens than requested
  InsufficientContractBalance: (args) => {
    if (args && args.length >= 2) {
      return `Not enough tickets available. The contract holds ${args[0]} ticket(s) ` +
             `but you requested ${args[1]}.`;
    }
    return "Not enough tickets available in the contract to fulfil this purchase.";
  },

  // Triggered by buyTicket() when amount > MAX_PER_PURCHASE (10)
  ExceedsMaxPerPurchase: (args) => {
    if (args && args.length >= 2) {
      return `Purchase limit exceeded. You requested ${args[0]} ticket(s) but the maximum ` +
             `per transaction is ${args[1]}.`;
    }
    return "You can only purchase up to 10 tickets per transaction.";
  },

  // Triggered by transfer() / transferFrom() when sender balance is too low
  InsufficientBalance: (args) => {
    if (args && args.length >= 2) {
      return `Insufficient token balance. You have ${args[0]} STKT but tried to send ${args[1]} STKT.`;
    }
    return "Insufficient STKT balance to complete this transfer.";
  },

  // Triggered by transferFrom() when allowance is too low
  InsufficientAllowance: (args) => {
    if (args && args.length >= 2) {
      return `Insufficient allowance. The approved amount is ${args[0]} STKT ` +
             `but ${args[1]} STKT is required. Please approve the spender first.`;
    }
    return "Insufficient allowance to complete this transfer. Please approve the spender first.";
  },

  // Triggered by transfer / approve / receive() on invalid address or plain ETH send
  InvalidRecipient: () =>
    "Invalid recipient address. Please check the address is a valid Ethereum address and try again.",

  // Triggered by buyTicket() / transfer() when amount is 0
  ZeroAmount: () =>
    "Amount must be greater than zero.",

  // Triggered by onlyOwner functions called by a non-owner
  NotOwner: () =>
    "This action is restricted to the contract owner.",

  // Triggered by buyTicket() / setTicketPrice(0) when price is unset or zero
  PriceNotSet: () =>
    "The ticket price has not been set or is zero. Please contact the contract owner.",

  // Triggered by nonReentrant modifier if somehow re-entered
  ReentrantCall: () =>
    "A transaction is already in progress for this contract. Please wait and try again.",

  // Triggered if a direct transfer to the contract address is attempted
  TransferToContractNotAllowed: () =>
    "Transfers directly to the contract address are not permitted.",

  // Triggered by ownerWithdraw() if the ETH transfer to owner fails
  WithdrawFailed: () =>
    "Withdrawal failed. The ETH transfer to the owner address was rejected. Please try again.",
};

/**
 * parseTransactionError(err)
 *
 * Accepts a raw error thrown by an ethers.js transaction or contract call.
 * Returns a human-readable string — never re-throws, never exposes raw errors.
 *
 * Resolution order:
 *   1. ACTION_REJECTED / EIP-1193 code 4001  → user rejected in MetaMask
 *   2. err.revert.name present               → look up in CUSTOM_ERROR_MESSAGES
 *   3. err.reason present                    → use as readable fallback
 *   4. err.message contains known keywords   → keyword-based fallback
 *   5. Catch-all                             → generic failure message
 *
 * @param   {Error}  err  Raw error from a failed ethers.js call
 * @returns {string}      Human-readable error message for display
 */
export function parseTransactionError(err) {
  if (!err) {
    return "An unknown error occurred. Please try again.";
  }

  // --- 1. User rejected the transaction in MetaMask ---
  const isRejected =
    err.code === "ACTION_REJECTED"   ||
    err.code === 4001                ||
    err?.info?.error?.code === 4001  ||
    err?.cause?.code === 4001;

  if (isRejected) {
    return "Transaction rejected. You cancelled the transaction in MetaMask.";
  }

  // --- 2. On-chain revert with a known custom error ---
  const revertName = err?.revert?.name || err?.data?.errorName;

  if (revertName && CUSTOM_ERROR_MESSAGES[revertName]) {
    const args    = err?.revert?.args || err?.data?.errorArgs || [];
    // Convert BigInt args to strings for readable interpolation
    const strArgs = args.map(a => (typeof a === "bigint" ? a.toString() : a));
    return CUSTOM_ERROR_MESSAGES[revertName](strArgs);
  }

  // --- 3. Revert with a readable reason string (non-custom error path) ---
  if (err.reason && typeof err.reason === "string") {
    return `Transaction reverted: ${err.reason}`;
  }

  // --- 4. Keyword-based fallback for common error message patterns ---
  const msg = (err.message || "").toLowerCase();

  if (msg.includes("insufficient funds")) {
    return "Insufficient ETH in your wallet to cover this transaction and gas fees.";
  }
  if (msg.includes("nonce")) {
    return "Transaction nonce error. Please reset your MetaMask account nonce and try again.";
  }
  if (msg.includes("gas")) {
    return "Gas estimation failed. The transaction may revert — check your inputs and try again.";
  }
  if (msg.includes("network") || msg.includes("disconnected")) {
    return "Network error. Please check your internet connection and that MetaMask is on Sepolia.";
  }

  // --- 5. Catch-all ---
  return "Transaction failed. Please check your inputs and try again, " +
         "or view the transaction on Sepolia Etherscan for details.";
}

// -----------------------------------------------------------------------------
//  7. waitWithTimeout()
// -----------------------------------------------------------------------------

/**
 * waitWithTimeout(txResponse, timeoutMs)
 *
 * Wraps txResponse.wait() in a Promise.race() against a configurable timeout.
 * If the receipt is not received within timeoutMs, throws a descriptive error
 * that includes the Sepolia Etherscan link so the user can track the transaction
 * manually.
 *
 * On success:  returns the transaction receipt from txResponse.wait()
 * On timeout:  throws Error with pending status message + Etherscan link
 * On revert:   re-throws the raw error for parseTransactionError() to handle
 *
 * Usage (in page JS):
 *   const tx      = await contract.buyTicket(amount, { value: totalCost });
 *   const receipt = await waitWithTimeout(tx);    // throws if pending > 60s
 *
 * @param   {ethers.TransactionResponse} txResponse  Response from a contract call
 * @param   {number}                     timeoutMs   Timeout in ms (default: 60000)
 * @returns {Promise<ethers.TransactionReceipt>}
 * @throws  {Error} on timeout, or re-throws raw error on on-chain failure
 */
export async function waitWithTimeout(txResponse, timeoutMs = 60_000) {
  const txHash = txResponse?.hash || "unknown";

  // Build the timeout race leg — rejects after timeoutMs milliseconds
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error(
        `Transaction is taking longer than expected and may still be pending. ` +
        `No funds have been lost — the transaction was submitted successfully. ` +
        `Track its status here: ${getEtherscanLink(txHash)}`
      ));
    }, timeoutMs);
  });

  // Race: whichever settles first wins.
  // txResponse.wait() resolves with receipt on success, rejects on revert.
  // On revert, the raw error is re-thrown for parseTransactionError() to handle upstream.
  const receipt = await Promise.race([
    txResponse.wait(),
    timeoutPromise,
  ]);

  return receipt;
}