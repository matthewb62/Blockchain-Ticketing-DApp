// =============================================================================
//  transfer.js — ERC-20 token transfer logic (ticket redemption)
//  Imported by: transfer-tokens.html
//
//  Responsibilities:
//    - Fetch sender and contract STKT balances for display
//    - Pre-flight check: sender balance >= requested amount
//    - Execute ERC-20 transfer() from connected wallet to CONTRACT_ADDRESS
//    - Wait for confirmation with 60s timeout
//    - Return updated balances after confirmation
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
//  Module-level read-only provider and contract — cached on first use
// -----------------------------------------------------------------------------
let _roProvider = null;
let _roContract = null;

async function getROContract() {
  if (!_roContract) {
    _roProvider = typeof window.ethereum !== "undefined"
      ? new ethers.BrowserProvider(window.ethereum)
      : new ethers.JsonRpcProvider((await import("./config.js")).SEPOLIA_RPC_URL);
    _roContract = getContract(_roProvider);
  }
  return _roContract;
}

// -----------------------------------------------------------------------------
//  formatTokens(rawBigInt)
//  Converts a raw ERC-20 balance (18 decimals) to a whole ticket count string.
//  1 ticket = 1 * 10^18 raw units.
// -----------------------------------------------------------------------------
function formatTokens(rawBigInt) {
  return (rawBigInt / (10n ** 18n)).toString();
}

// -----------------------------------------------------------------------------
//  fetchTransferBalances()
//  Fetches STKT balances for both the connected wallet and the contract
//  in a single Promise.all() call.
//
//  Called on page load and again after confirmation to show updated state.
//  Returns human-readable whole-number token counts.
//
//  @returns {Promise<{ senderAddress: string, senderBalance: string, contractBalance: string }>}
// -----------------------------------------------------------------------------
export async function fetchTransferBalances() {
  const signer  = await connectMetaMask();
  const address = await signer.getAddress();

  const contract = await getROContract();

  const [senderRaw, contractRaw] = await Promise.all([
    contract.balanceOf(address),
    contract.balanceOf(CONTRACT_ADDRESS),
  ]);

  return {
    senderAddress:   address,
    senderBalance:   senderRaw.toString(),
    contractBalance: formatTokens(contractRaw),
    // Raw BigInt kept for pre-flight check in transferTokens()
    senderRaw,
  };
}

// -----------------------------------------------------------------------------
//  transferTokens(quantity, onStateChange)
//
//  Executes the full ticket redemption flow:
//
//    1. Connect MetaMask (handles: not installed, rejected, wrong network)
//    2. Pre-flight: fetch sender's live STKT balance
//    3. Validate sender holds >= quantity tokens — fail fast before MetaMask
//    4. Submit ERC-20 transfer(CONTRACT_ADDRESS, quantity * 10^18)
//    5. Wait for confirmation with 60s timeout (waitWithTimeout)
//    6. Fetch updated balances for both sender and contract
//    7. Emit confirmed state with updated balances and tx hash
//
//  State transitions emitted via onStateChange(payload):
//    { state: "awaiting-approval" }
//    { state: "pending",    txHash: string }
//    { state: "confirmed",  txHash: string, senderBalance: string, contractBalance: string }
//    { state: "failed",     message: string }
//
//  @param {number}   quantity       Whole ticket units to transfer (1+)
//  @param {Function} onStateChange  State machine callback — page owns all rendering
// -----------------------------------------------------------------------------
export async function transferTokens(quantity, onStateChange) {
  try {

    // ── Step 1: Connect MetaMask ───────────────────────────────────────────
    const signer  = await connectMetaMask();
    const address = await signer.getAddress();

    // ── Step 2: Fetch live sender balance for pre-flight ──────────────────
    const roContract     = await getROContract();        // read-only (cached)
    const signerContract = getContract(signer);          // write-capable (for transfer)

    const senderRaw = await roContract.balanceOf(address);

    // ── Step 3: Pre-flight balance check ──────────────────────────────────
    // Buyer balances are stored as raw ticket counts (no 10^18 scaling) —
    // buyTicket(n) does _balances[buyer] += n, so 2 tickets → balanceOf = 2.
    const qtyBigInt = BigInt(quantity);

    if (senderRaw < qtyBigInt) {
      throw new Error(
        `Insufficient STKT balance. You hold ${senderRaw.toString()} ticket(s) ` +
        `but requested to transfer ${quantity}. ` +
        `Please reduce the quantity and try again.`
      );
    }

    // ── Step 4: Submit ERC-20 transfer ────────────────────────────────────
    // Triggers MetaMask approval popup.
    // Pass qtyBigInt directly — contract stores 1 ticket = 1 raw unit.
    onStateChange({ state: "awaiting-approval" });

    const tx = await signerContract.transfer(CONTRACT_ADDRESS, qtyBigInt);

    // ── Step 5: Transaction submitted — show hash while waiting ───────────
    onStateChange({ state: "pending", txHash: tx.hash });

    // waitWithTimeout() races txResponse.wait() against 60s.
    // On timeout: throws human-readable Error with Etherscan link.
    // On revert:  re-throws raw error for parseTransactionError().
    await waitWithTimeout(tx);

    // ── Step 6: Fetch updated balances for both parties ───────────────────
    const [newSenderRaw, newContractRaw] = await Promise.all([
      roContract.balanceOf(address),
      roContract.balanceOf(CONTRACT_ADDRESS),
    ]);

    // ── Step 7: Emit confirmed with updated state ──────────────────────────
    onStateChange({
      state:           "confirmed",
      txHash:          tx.hash,
      senderBalance:   newSenderRaw.toString(),
      contractBalance: formatTokens(newContractRaw),
    });

  } catch (err) {
    // Classify error: pre-flight errors have a clean .message we authored.
    // Transaction errors from ethers have .code / .info / .revert.
    const isOurError = (
      err.message &&
      !err.code   &&
      !err.info   &&
      !err.revert
    );

    const message = isOurError
      ? err.message
      : parseTransactionError(err);

    onStateChange({ state: "failed", message });
  }
}