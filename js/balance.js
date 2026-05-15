// =============================================================================
//  balance.js — Balance fetching logic for all three roles
//  Imported by: check-balance.html
//
//  Roles:
//    attendee — own ETH + STKT balance
//    doorman  — verify any address holds >= 1 STKT (entry validation)
//    venue    — contract's STKT inventory + ETH held from sales
// =============================================================================

import {
  SEPOLIA_RPC_URL,
  CONTRACT_ADDRESS,
  getContract,
} from "./config.js";

import {
  connectMetaMask,
  displayError,
  displaySuccess,
} from "./utils.js";

// -----------------------------------------------------------------------------
//  Module state
// -----------------------------------------------------------------------------
let _provider       = null; // ethers.BrowserProvider — shared across role fetches
let _signer         = null; // ethers.Signer — set once on connect, reused
let _contract       = null; // read-only contract instance (provider, not signer)
let _cachedAddress  = null; // connected account address — cached after first connect
let _interval       = null; // active setInterval handle — always cancel before creating

// Stored refresh parameters — used by pauseAutoRefresh / resumeAutoRefresh
let _currentFetchFn   = null;
let _currentOnSuccess = null;
let _currentOnError   = null;

// How often to auto-refresh each role's data (milliseconds)
const REFRESH_MS = 15_000;

// -----------------------------------------------------------------------------
//  Internal: ensure MetaMask is connected and provider/contract are ready
//  Returns the signer. Throws a human-readable error on failure (via connectMetaMask).
// -----------------------------------------------------------------------------
async function ensureConnected() {
  if (_signer) return _signer; // already connected — reuse

  // connectMetaMask() handles: not installed, rejected, wrong network
  _signer        = await connectMetaMask();
  _provider      = new ethers.BrowserProvider(window.ethereum);
  _contract      = getContract(_provider);
  _cachedAddress = await _signer.getAddress(); // cache once — reused on every refresh tick

  return _signer;
}

// -----------------------------------------------------------------------------
//  Internal: cancel any running auto-refresh interval
// -----------------------------------------------------------------------------
function cancelInterval() {
  if (_interval !== null) {
    clearInterval(_interval);
    _interval = null;
  }
}

// -----------------------------------------------------------------------------
//  Formatting helpers (local to balance.js)
// -----------------------------------------------------------------------------

/**
 * Format a raw BigInt wei value to ETH string with 4 decimal places.
 * e.g. 1234567890000000000n → "1.2346 ETH"
 */
function formatEth(weiBigInt) {
  // ethers.formatEther returns a full decimal string; we trim to 4 dp
  const full     = ethers.formatEther(weiBigInt);
  const [int, dec = ""] = full.split(".");
  const trimmed  = (dec + "0000").slice(0, 4);
  return `${int}.${trimmed} ETH`;
}

/**
 * Format a raw BigInt token value (18 decimals) to whole ticket count.
 * Contract stores 1 ticket as 1 token unit (not 10^18), so no decimals needed
 * for display — but we divide by 10^18 to convert raw balanceOf() output.
 * e.g. 3000000000000000000n → "3"
 */
function formatTokens(rawBigInt) {
  // 1 STKT = 10^18 raw units (standard ERC-20 with 18 decimals)
  const whole = rawBigInt / (10n ** 18n);
  return whole.toString();
}

// =============================================================================
//  ATTENDEE ROLE
//  Fetches connected wallet's ETH balance and STKT token balance.
// =============================================================================

/**
 * fetchAttendeeBalances()
 * Queries ETH balance via provider.getBalance() and STKT balance via
 * contract.balanceOf() for the connected MetaMask account.
 *
 * @returns {Promise<{ address: string, ethBalance: string, tokenBalance: string }>}
 * @throws  {Error} with human-readable message on any failure
 */
export async function fetchAttendeeBalances() {
  await ensureConnected();
  const address = _cachedAddress;

  const [rawEth, rawTokens] = await Promise.all([
    _provider.getBalance(address),
    _contract.balanceOf(address),
  ]);

  return {
    address,
    ethBalance:   formatEth(rawEth),
    tokenBalance: rawTokens.toString(),
  };
}

// =============================================================================
//  DOORMAN ROLE
//  Validates an arbitrary address and checks whether it holds >= 1 STKT.
// =============================================================================

/**
 * validateAddress(raw)
 * Returns true if `raw` is a valid checksummed or unchecksummed Ethereum address.
 */
export function validateAddress(raw) {
  try {
    ethers.getAddress(raw); // throws if invalid
    return true;
  } catch {
    return false;
  }
}

/**
 * fetchDoormanVerification(rawAddress)
 * Queries STKT balance for the given address and returns an entry verdict.
 *
 * @param   {string} rawAddress  Raw address string from the input field
 * @returns {Promise<{ address: string, tokenBalance: string, entryAllowed: boolean }>}
 * @throws  {Error} with human-readable message on any failure
 */
export async function fetchDoormanVerification(rawAddress) {
  await ensureConnected();

  // Normalise to checksummed address (throws if invalid — caught by caller)
  const address = ethers.getAddress(rawAddress.trim());

  const rawTokens = await _contract.balanceOf(address);

  return {
    address,
    tokenBalance: rawTokens.toString(),
    entryAllowed: rawTokens > 0n,
  };
}

// =============================================================================
//  VENUE ROLE
//  Fetches the contract's own STKT inventory and ETH balance from ticket sales.
// =============================================================================

/**
 * fetchVenueBalances()
 * Queries balanceOf(contractAddress) for remaining ticket inventory,
 * and provider.getBalance(contractAddress) for accumulated ETH from sales.
 *
 * @returns {Promise<{ contractAddress: string, ticketInventory: string, ethHeld: string }>}
 * @throws  {Error} with human-readable message on any failure
 */
export async function fetchVenueBalances() {
  await ensureConnected();

  const [rawTokens, rawEth] = await Promise.all([
    _contract.balanceOf(CONTRACT_ADDRESS),
    _provider.getBalance(CONTRACT_ADDRESS),
  ]);

  return {
    contractAddress: CONTRACT_ADDRESS,
    ticketInventory: formatTokens(rawTokens),
    ethHeld:         formatEth(rawEth),
  };
}

// =============================================================================
//  Auto-refresh controller
//  Called by check-balance.html whenever a role fetch is triggered.
//  Cancels any running interval, then starts a new one for the given role.
// =============================================================================

/**
 * startAutoRefresh(fetchFn, onSuccess, onError)
 * Runs fetchFn() immediately, then every REFRESH_MS milliseconds.
 * Any previous interval is cancelled first — safe to call on role switch.
 *
 * @param {Function} fetchFn    Async function that returns role data
 * @param {Function} onSuccess  Called with the result of fetchFn()
 * @param {Function} onError    Called with a human-readable error string on failure
 */
export function startAutoRefresh(fetchFn, onSuccess, onError) {
  cancelInterval();

  _currentFetchFn   = fetchFn;
  _currentOnSuccess = onSuccess;
  _currentOnError   = onError;

  // Run immediately, then on each interval tick
  async function tick() {
    try {
      const data = await fetchFn();
      onSuccess(data);
    } catch (err) {
      onError(err.message || "An unexpected error occurred.");
    }
  }

  tick(); // immediate first run
  _interval = setInterval(tick, REFRESH_MS);
}

/**
 * stopAutoRefresh()
 * Explicitly cancels the running interval.
 * Called when the page unloads or when a manual stop is needed.
 */
export function stopAutoRefresh() {
  cancelInterval();
}

export function pauseAutoRefresh() {
  cancelInterval();
}

export function resumeAutoRefresh() {
  if (_currentFetchFn) {
    startAutoRefresh(_currentFetchFn, _currentOnSuccess, _currentOnError);
  }
}