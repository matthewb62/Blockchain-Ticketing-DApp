// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =============================================================================
//  TicketToken (STKT) — ERC-20 + Payable Ticket Purchase
//  Deployed to: Sepolia Testnet
//  Author: SETHTicket Project
// =============================================================================

// ---------------------------------------------------------------------------
//  Custom Errors (gas-efficient alternatives to require strings)
// ---------------------------------------------------------------------------
error NotOwner();
error ZeroAmount();
error IncorrectPayment(uint256 sent, uint256 required);
error InsufficientContractBalance(uint256 available, uint256 requested);
error InsufficientBalance(uint256 available, uint256 requested);
error InsufficientAllowance(uint256 available, uint256 requested);
error InvalidRecipient();
error TransferToContractNotAllowed();
error WithdrawFailed();
error ReentrantCall();
error PriceNotSet();
error ExceedsMaxPerPurchase(uint256 requested, uint256 maximum);  // Amendment 1

// ---------------------------------------------------------------------------
//  TicketToken Contract
// ---------------------------------------------------------------------------
contract TicketToken {

    // -----------------------------------------------------------------------
    //  ERC-20 State
    // -----------------------------------------------------------------------
    string  public constant name     = "SETHTicket";
    string  public constant symbol   = "STKT";
    uint8   public constant decimals = 18;

    uint256 private _totalSupply;

    mapping(address => uint256)                     private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;

    // -----------------------------------------------------------------------
    //  Ownership
    // -----------------------------------------------------------------------
    address public owner;
    bool    private _locked;                       // packed with owner — shares 32-byte slot

    // -----------------------------------------------------------------------
    //  Ticket Sale State
    // -----------------------------------------------------------------------
    uint256 public ticketPrice;                    // price per ticket in wei
    uint256 public constant MAX_PER_PURCHASE = 10; // Amendment 1: max tickets per transaction

    // -----------------------------------------------------------------------
    //  ERC-20 Events
    // -----------------------------------------------------------------------
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    // -----------------------------------------------------------------------
    //  Custom Events
    // -----------------------------------------------------------------------
    event TicketPurchased(address indexed buyer, uint256 amount, uint256 totalCost);
    event TicketPriceUpdated(uint256 oldPrice, uint256 newPrice);
    event OwnerWithdrawal(address indexed to, uint256 amount);
    event WithdrawCompleted(uint256 amount);       // Amendment 4

    // -----------------------------------------------------------------------
    //  Modifiers
    // -----------------------------------------------------------------------

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_locked) revert ReentrantCall();
        _locked = true;
        _;
        _locked = false;
    }

    // -----------------------------------------------------------------------
    //  Constructor
    //  Amendment 3: reverts if initialTicketPriceWei is zero.
    //  Mints 1,000,000 STKT to the CONTRACT address so buyTicket() can
    //  transfer directly from contract balance — not from the deployer.
    // -----------------------------------------------------------------------
    constructor(uint256 initialTicketPriceWei) {
        if (initialTicketPriceWei == 0) revert PriceNotSet(); // Amendment 3

        owner       = msg.sender;
        ticketPrice = initialTicketPriceWei;

        // 1,000,000 tokens x 10^18 (18 decimals)
        uint256 supply = 1_000_000 * (10 ** decimals);
        _totalSupply = supply;

        // Assign entire supply to the contract itself so buyTicket() works immediately
        _balances[address(this)] = supply;

        // Emit Transfer from zero address to signal mint — recipient is the contract
        emit Transfer(address(0), address(this), supply);
    }

    // =======================================================================
    //  ERC-20 Standard Interface
    // =======================================================================

    /// @notice Returns the total token supply
    function totalSupply() external view returns (uint256) {
        return _totalSupply;
    }

    /// @notice Returns the token balance of `account`
    function balanceOf(address account) external view returns (uint256) {
        return _balances[account];
    }

    /// @notice Transfers `amount` tokens from caller to `to`
    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    /// @notice Returns the allowance `spender` has over `tokenOwner`'s tokens
    function allowance(address tokenOwner, address spender) external view returns (uint256) {
        return _allowances[tokenOwner][spender];
    }

    /// @notice Approves `spender` to spend `amount` tokens on behalf of caller
    function approve(address spender, uint256 amount) external returns (bool) {
        if (spender == address(0)) revert InvalidRecipient();
        _allowances[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    /// @notice Transfers `amount` tokens from `from` to `to` using allowance mechanism
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 currentAllowance = _allowances[from][msg.sender];
        if (currentAllowance < amount)
            revert InsufficientAllowance(currentAllowance, amount);

        // Decrease allowance before transfer (CEI pattern)
        unchecked {
            _allowances[from][msg.sender] = currentAllowance - amount;
        }

        _transfer(from, to, amount);
        emit Approval(from, msg.sender, _allowances[from][msg.sender]);
        return true;
    }

    // =======================================================================
    //  Ticket Purchase Extension
    // =======================================================================

    /// @notice Purchase `amount` tickets by sending exactly `ticketPrice * amount` wei.
    ///         Tokens are transferred from the contract's own balance to the buyer.
    /// @param  amount Number of tickets to purchase (max MAX_PER_PURCHASE per transaction)
    function buyTicket(uint256 amount) external payable nonReentrant {
        // --- Checks ---
        uint256 price = ticketPrice; // cache storage read — avoids second SLOAD for totalCost
        if (price == 0)  revert PriceNotSet();
        if (amount == 0) revert ZeroAmount();

        // Amendment 1: cap tickets per transaction
        if (amount > MAX_PER_PURCHASE)
            revert ExceedsMaxPerPurchase(amount, MAX_PER_PURCHASE);

        // DECIMAL NOTE (Amendment 5):
        // `amount` is in whole human-readable tickets (e.g. amount = 3 means 3 tickets).
        // Tokens are stored with 18 decimals internally, so 1 ticket = 1 * 10^18 token units.
        // `ticketPrice` must be set as: the price per ONE whole ticket in wei.
        //
        // Example: to charge 0.01 ETH per ticket -> setTicketPrice(10_000_000_000_000_000)
        //                                           i.e. 0.01 * 10^18 = 10000000000000000 wei
        //
        // Frontend guidance:
        //   - Pass the user's ticket count directly as `amount` (no 10^18 scaling needed here).
        //   - When displaying balanceOf() results, divide by 10^18 to get a human-readable balance.
        //   - msg.value must equal ticketPrice * amount exactly (no rounding, no partial payment).
        uint256 totalCost;
        unchecked { totalCost = price * amount; } // overflow impossible: price ≤ 10^18, amount ≤ 10
        if (msg.value != totalCost)
            revert IncorrectPayment(msg.value, totalCost);

        uint256 contractBalance = _balances[address(this)];
        if (contractBalance < amount)
            revert InsufficientContractBalance(contractBalance, amount);

        // --- Effects ---
        unchecked {
            _balances[address(this)] -= amount;
            _balances[msg.sender]    += amount;
        }

        // --- Interactions (ETH stays in contract until ownerWithdraw is called) ---
        emit Transfer(address(this), msg.sender, amount);
        emit TicketPurchased(msg.sender, amount, totalCost);
    }

    /// @notice Owner-only: update the price per ticket in wei
    function setTicketPrice(uint256 newPriceWei) external onlyOwner {
        if (newPriceWei == 0) revert PriceNotSet();
        uint256 oldPrice = ticketPrice;
        ticketPrice = newPriceWei;
        emit TicketPriceUpdated(oldPrice, newPriceWei);
    }

    /// @notice Owner-only: withdraw all accumulated ETH from ticket sales
    function ownerWithdraw() external onlyOwner nonReentrant {
        uint256 balance = address(this).balance;
        if (balance == 0) revert ZeroAmount();

        (bool success, ) = owner.call{value: balance}("");
        if (!success) revert WithdrawFailed();

        emit OwnerWithdrawal(owner, balance);   // who received and how much
        emit WithdrawCompleted(balance);         // Amendment 4: auditability event
    }

    // =======================================================================
    //  Internal Helpers
    // =======================================================================

    /// @dev Core transfer logic shared by transfer() and transferFrom()
    function _transfer(address from, address to, uint256 amount) internal {
        if (to == address(0)) revert InvalidRecipient();
        if (amount == 0)      revert ZeroAmount();

        uint256 fromBalance = _balances[from];
        if (fromBalance < amount)
            revert InsufficientBalance(fromBalance, amount);

        unchecked {
            _balances[from] -= amount;
            _balances[to]   += amount;
        }

        emit Transfer(from, to, amount);
    }

    // =======================================================================
    //  Fallback / Receive
    // =======================================================================

    /// @dev Amendment 2: reject plain ETH sends with a custom error (consistent, no strings)
    receive() external payable {
        revert InvalidRecipient();
    }

    /// @dev Reject any unrecognised function selector
    fallback() external payable {
        revert InvalidRecipient();
    }
}