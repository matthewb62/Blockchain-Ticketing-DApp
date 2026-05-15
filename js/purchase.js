// =============================================================================
//  purchase.js — Ticket purchase transaction logic
//  Imported by: purchase-ticket.html
//
//  Responsibilities:
//    - Fetch live ticketPrice from contract (never cached)
//    - Pre-flight inventory check before touching MetaMask
//    - Build, sign, and broadcast buyTicket() transaction via MetaMask
//    - Wait for confirmation with 60s timeout
// =============================================================================

import {
  CONTRACT_ADDRESS,
  getContract,
} from "./config.js";

import {
  connectMetaMask,
  parseTransactionError,
  waitWithTimeout,
} from "./utils.js";

// -----------------------------------------------------------------------------
//  Module-level read-only provider — lazily initialised, reused across calls
// -----------------------------------------------------------------------------
let _roProvider = null;

async function _getReadOnlyContract() {
  if (!_roProvider) {
    _roProvider = typeof window.ethereum !== "undefined"
      ? new ethers.BrowserProvider(window.ethereum)
      : new ethers.JsonRpcProvider((await import("./config.js")).SEPOLIA_RPC_URL);
  }
  return getContract(_roProvider);
}

// -----------------------------------------------------------------------------
//  fetchTicketPrice()
//  Reads the live ticketPrice state variable from the contract.
//  Uses a read-only provider so no MetaMask prompt is triggered.
//  Always called fresh — never returns a cached value.
//
//  @returns {Promise<bigint>}  Raw ticket price in wei as BigInt
// -----------------------------------------------------------------------------
export async function fetchTicketPrice() {
  const contract = await _getReadOnlyContract();
  const price    = await contract.ticketPrice();
  return price; // BigInt
}

// -----------------------------------------------------------------------------
//  fetchContractTokenBalance()
//  Reads balanceOf(CONTRACT_ADDRESS) for the pre-flight inventory check.
//  Uses the same read-only provider pattern as fetchTicketPrice().
//
//  @returns {Promise<bigint>}  Raw token balance of the contract as BigInt
// -----------------------------------------------------------------------------
export async function fetchContractTokenBalance() {
  const contract = await _getReadOnlyContract();
  return await contract.balanceOf(CONTRACT_ADDRESS);
}

// -----------------------------------------------------------------------------
//  purchaseTickets(quantity, onStateChange)
//
//  Executes the full ticket purchase flow against the agreed transaction
//  skeleton from the error handling architecture:
//
//    1. Connect MetaMask (handles: not installed, rejected, wrong network)
//    2. Pre-flight: read live ticketPrice and contract inventory
//    3. Validate inventory is sufficient — fail fast, never touch MetaMask
//    4. Compute exact msg.value from live ticketPrice (never cached/displayed)
//    5. Submit transaction — MetaMask approval popup
//    6. Wait for confirmation with 60s timeout (waitWithTimeout)
//    7. Return receipt on success; throw translated error on any failure
//
//  onStateChange(state, payload) is called at each transition so the page
//  can update its UI without purchase.js knowing anything about the DOM.
//
//  State transitions emitted:
//    { state: "awaiting-approval" }
//    { state: "pending",    txHash: string }
//    { state: "confirmed",  receipt: object, newBalance: string, txHash: string }
//    { state: "failed",     message: string }
//
//  @param {number}   quantity      Number of tickets (1–10, validated by caller)
//  @param {Function} onStateChange State machine callback
// -----------------------------------------------------------------------------
export async function purchaseTickets(quantity, onStateChange) {
  // Wrap entire flow — no raw error ever escapes to the page
  try {

    // ── Step 1: Connect MetaMask ───────────────────────────────────────────
    // connectMetaMask() handles: not installed, rejected, wrong network.
    // Throws a human-readable Error on any failure — caught at the bottom.
    const signer  = await connectMetaMask();
    const address = await signer.getAddress();

    // ── Step 2: Read live ticketPrice and inventory simultaneously ─────────
    // CRITICAL: always fetch ticketPrice fresh here, immediately before
    // computing msg.value. The displayed price may be stale if the owner
    // called setTicketPrice() since the page loaded.
    const provider    = new ethers.BrowserProvider(window.ethereum);
    const contract    = getContract(provider);
    const signerContract = getContract(signer);

    const [livePrice, contractBalance] = await Promise.all([
      contract.ticketPrice(),         // BigInt — wei per ticket
      contract.balanceOf(CONTRACT_ADDRESS), // BigInt — raw token units
    ]);

    // ── Step 3: Pre-flight inventory check ────────────────────────────────
    // Fail fast before MetaMask is involved. contractBalance is in raw token
    // units (1 ticket = 1 raw unit in our contract's internal accounting).
    const qtyBigInt = BigInt(quantity);
    if (contractBalance < qtyBigInt) {
      const available = contractBalance.toString();
      throw new Error(
        `Insufficient ticket inventory. The contract holds ${available} ticket(s) ` +
        `but you requested ${quantity}. Please reduce your quantity and try again.`
      );
    }

    // ── Step 4: Compute exact msg.value ───────────────────────────────────
    // Uses the live price fetched in Step 2, not the price displayed on screen.
    const totalCost = livePrice * qtyBigInt; // BigInt × BigInt = BigInt (wei)

    // ── Step 5: Submit transaction — triggers MetaMask approval popup ──────
    onStateChange({ state: "awaiting-approval" });

    const tx = await signerContract.buyTicket(qtyBigInt, {
      value: totalCost, // exact wei — contract reverts on any mismatch
    });

    // ── Step 6: Transaction submitted — show hash while waiting ───────────
    onStateChange({ state: "pending", txHash: tx.hash });

    // waitWithTimeout() races txResponse.wait() against a 60s timeout.
    // On timeout: throws a human-readable Error with the Etherscan link.
    // On revert:  re-throws raw error for parseTransactionError() below.
    const receipt = await waitWithTimeout(tx);

    // ── Step 7: Confirmed — fetch updated token balance for the buyer ──────
    const newRawBalance  = await contract.balanceOf(address);
    const newBalance     = newRawBalance.toString();

    onStateChange({
      state:      "confirmed",
      receipt,
      txHash:     tx.hash,
      newBalance,
    });

  } catch (err) {
    // All failure states funnel here.
    // connectMetaMask() errors already have human-readable .message.
    // Transaction errors (rejection, revert) go through parseTransactionError().
    // Inventory pre-flight errors have a human-readable .message already.
    //
    // We distinguish pre-flight errors (have a clean .message we authored)
    // from raw transaction errors (need parseTransactionError()).
    const isOurError = err._isPreFlight || (
      err.message &&
      !err.code &&         // ethers errors always have a code
      !err.info &&         // ethers v6 wraps provider errors in err.info
      !err.revert          // revert errors have err.revert
    );

    const message = isOurError
      ? err.message
      : parseTransactionError(err);

    onStateChange({ state: "failed", message });
  }
}