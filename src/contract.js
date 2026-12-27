
import { ethers } from "ethers";
import LostLinkABI from "./contracts/LostLink.json";

const contractAddress = "0x69Edb51ebfaf56B0e1FdE97DAdbD2d4c98188D81";

const SEPOLIA_CHAIN_ID = 11155111n;
const SEPOLIA_RPC_URL =
    "https://ethereum-sepolia-rpc.publicnode.com";

let provider;
let signer;
let contract;

// Connect MetaMask
export async function connectWallet() {
    if (!window.ethereum) {
        throw new Error("Please install MetaMask!");
    }

    provider = new ethers.BrowserProvider(window.ethereum);

    const accounts = await provider.send("eth_requestAccounts", []);

    if (accounts.length === 0) {
        throw new Error("No wallet account selected.");
    }

    return await updateWalletAccount(accounts[0]);
}

// Set the selected wallet account
export async function updateWalletAccount(address) {
    if (!window.ethereum) {
        throw new Error("Please install MetaMask!");
    }

    provider = new ethers.BrowserProvider(window.ethereum);

    const network = await provider.getNetwork();

    if (network.chainId !== SEPOLIA_CHAIN_ID) {
        signer = null;
        contract = null;
        throw new Error("Please switch MetaMask to Sepolia.");
    }

    signer = await provider.getSigner(address);

    contract = new ethers.Contract(
        contractAddress,
        LostLinkABI,
        signer
    );

    return await signer.getAddress();
}

// Get the connected contract
export function getContract() {
    if (!contract) {
        throw new Error("Please connect your wallet first.");
    }

    return contract;
}

// Get the connected wallet address
export async function getWalletAddress() {
    return signer ? await signer.getAddress() : null;
}

// Create the exact message that the Edge Function will verify

export function createReportSignatureMessage(d) {
    return [
        "LostLink report details authorization",
        "Chain ID: 11155111",
        `Contract: ${contractAddress.toLowerCase()}`,
        `Item ID: ${Number(d.blockchain_item_id)}`,
        `Owner: ${d.owner_wallet.toLowerCase()}`,
        `Transaction: ${d.transaction_hash.toLowerCase()}`,
        `Item name: ${d.item_name}`,
        `Category: ${d.category}`,
        `Location: ${d.location}`,
        `Description: ${d.description}`,
        `Private identifying feature: ${d.secret_feature.trim()}`,
        `Type: ${d.post_type}`,
        `Date found: ${d.event_date}`
    ].join("\n");
}
export function createClaimSignatureMessage({
    blockchain_item_id,
    finder_wallet,
    explanation,
    contact,
    transaction_hash
}) {
    return [
        "LostLink finder response authorization",
        "Chain ID: 11155111",
        `Contract: ${contractAddress.toLowerCase()}`,
        `Item ID: ${Number(blockchain_item_id)}`,
        `Finder: ${finder_wallet.toLowerCase()}`,
        `Transaction: ${transaction_hash.toLowerCase()}`,
        `Unique feature: ${explanation.trim()}`,
        `Contact: ${contact.trim()}`
    ].join("\n");
}

// Ask the connected wallet to sign the report details
export async function signReportDetails(message) {
    if (!signer) {
        throw new Error("Please connect your wallet first.");
    }

    return await signer.signMessage(message);
}

// Report a lost item on Sepolia
export async function submitLostItem(
    name,
    category,
    location,
    reward
) {
    const lostLink = getContract();

    const previousCount = await lostLink.itemCount();

    const transaction = await lostLink.reportLostItem(
        name,
        category,
        location,
        {
            value: ethers.parseEther(reward || "0")
        }
    );

    const receipt = await transaction.wait();

    if (!receipt || receipt.status !== 1) {
        throw new Error("The blockchain transaction failed.");
    }

    const itemId = Number(previousCount) + 1;

    return {
        receipt,
        itemId
    };
}

// Submit a claim
export async function submitItemClaim(itemId) {
    const transaction = await getContract().submitClaim(itemId);

    const receipt = await transaction.wait();

    if (!receipt || receipt.status !== 1) {
        throw new Error("The claim transaction failed.");
    }

    return receipt;
}

// Read all items from Sepolia
export async function getAllItems() {
    const readProvider = new ethers.JsonRpcProvider(
        SEPOLIA_RPC_URL
    );

    const readContract = new ethers.Contract(
        contractAddress,
        LostLinkABI,
        readProvider
    );

    const totalItems = await readContract.itemCount();

    const statusNames = [
        "Open",
        "Claim Pending",
        "Claim Approved",
        "Returned",
        "Cancelled"
    ];

    const blockchainItems = [];

    for (
        let id = 1;
        id <= Number(totalItems);
        id++
    ) {
        const item = await readContract.getItem(id);

        blockchainItems.push({
            id: Number(item.id),
            name: item.itemName,
            category: item.category,
            location: item.location,
            reward: ethers.formatEther(item.reward),
            status:
                statusNames[Number(item.status)] || "Unknown",
            owner: item.owner,
            finder: item.finder,
            date: "Recorded on Sepolia",
            description: ""
        });
    }

    return blockchainItems.reverse();
}

// Disconnect wallet
export function disconnectWallet() {
    signer = null;
    contract = null;
}

// Owner approves a claim
export async function approveItemClaim(itemId) {
    const transaction = await getContract().approveClaim(itemId);

    const receipt = await transaction.wait();

    if (!receipt || receipt.status !== 1) {
        throw new Error("Approving the claim failed.");
    }

    return receipt;
}

// Owner rejects a claim
export async function rejectItemClaim(itemId) {
    const transaction = await getContract().rejectClaim(itemId);

    const receipt = await transaction.wait();

    if (!receipt || receipt.status !== 1) {
        throw new Error("Rejecting the claim failed.");
    }

    return receipt;
}
// Owner confirms the item is back (pays any reward to the finder)
export async function confirmItemReturn(itemId) {
    const transaction = await getContract().confirmReturn(itemId);
    const receipt = await transaction.wait();

    if (!receipt || receipt.status !== 1) {
        throw new Error("Confirming the return failed.");
    }

    return receipt;
}
export async function cancelReport(itemId) {
    const transaction = await getContract().cancelItem(itemId);
    await transaction.wait();
}