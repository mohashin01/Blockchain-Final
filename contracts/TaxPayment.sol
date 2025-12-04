// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title TaxPayment
 * @dev A smart contract to transparently collect tax payments
 * and forward them to a government treasury address. This contract
 * acts as an automated and auditable intermediary.
 */
contract TaxPayment {
    // This is a permanent, public variable that will store the government's
    // treasury wallet address. 'immutable' means it can only be set once
    // when the contract is created and can never be changed.
    address public immutable governmentTreasury;

    /**
     * @dev Event emitted when a tax payment is successfully processed.
     * This creates a public, verifiable receipt on the blockchain that
     * anyone can look up to confirm a payment.
     * @param taxpayer The address of the account that paid the tax.
     * @param amount The amount of ETH paid.
     * @param timestamp The exact time the payment was confirmed on the blockchain.
     */
    event TaxPaid(address indexed taxpayer, uint256 amount, uint256 timestamp);

    /**
     * @dev The constructor is a special function that runs only once,
     * when the contract is first deployed. We use it to permanently set
     * the government's official wallet address.
     * @param _treasuryAddress The MetaMask address of the government's treasury.
     */
    constructor(address _treasuryAddress) {
        // A safety check to ensure the address is valid.
        require(_treasuryAddress != address(0), "Invalid treasury address");
        governmentTreasury = _treasuryAddress;
    }

    /**
     * @dev The main function that taxpayers will call from their dashboard
     * to pay their tax. The 'payable' keyword is essential; it allows
     * this function to receive cryptocurrency (ETH).
     */
    function payTax() public payable {
        // A safety check to ensure a taxpayer doesn't accidentally send a payment of 0.
        require(msg.value > 0, "Tax amount must be greater than zero");

        // This line securely and automatically forwards the received ETH
        // to the government's treasury wallet.
        (bool success, ) = governmentTreasury.call{value: msg.value}("");
        require(success, "Failed to forward funds to treasury");

        // This line creates the permanent, public receipt for this transaction.
        // 'msg.sender' is the address of the person who called the function (the taxpayer).
        // 'msg.value' is the amount of ETH they sent.
        // 'block.timestamp' is the exact time the transaction was confirmed.
        emit TaxPaid(msg.sender, msg.value, block.timestamp);
    }
}
