import "./style.css";
import { supabase } from "./supabase.js";
import {
    connectWallet,
    disconnectWallet,
    submitLostItem,
    getAllItems,
    submitItemClaim,
    approveItemClaim,
    rejectItemClaim,
    getWalletAddress,
    updateWalletAccount,
    createReportSignatureMessage,
    signReportDetails,
    createClaimSignatureMessage,
    cancelReport,
    confirmItemReturn
} from "./contract.js";//make them available

const app = document.querySelector("#app");

let selectedItemPhoto = null;


document.addEventListener("change", (event) => {
    if (event.target.id !== "itemPhoto") return;

    const file = event.target.files[0];

    if (!file) return;

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        alert("Please select a JPG, PNG or WebP image.");
        event.target.value = "";
        return;
    }

    // Maximum photo size: 10 MB
    if (file.size > 10 * 1024 * 1024) {
        alert("Image must be 10 MB or smaller.");
        event.target.value = "";
        selectedItemPhoto = null;
        return;
    }

    selectedItemPhoto = file;

    const preview = document.querySelector("#photoPreview");
    const container = document.querySelector("#photoPreviewContainer");

    if (preview && container) {
        preview.src = URL.createObjectURL(file);
        container.style.display = "block";
    }
});


document.addEventListener("click", (event) => {
    if (event.target.id !== "removePhotoBtn") return;

    selectedItemPhoto = null;

    const input = document.querySelector("#itemPhoto");
    const preview = document.querySelector("#photoPreview");
    const container = document.querySelector("#photoPreviewContainer");

    if (input) input.value = "";
    if (preview) preview.src = "";
    if (container) container.style.display = "none";
});


// Temporary sample listings.
// Later, these will come from the LostLink smart contract.
let items = [];

const escapeHTML = (value) =>
    String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);

app.innerHTML = `
    <header class="navbar">
        <a href="#" class="logo">Lost<span>Link.</span></a>

        <nav>
            <a href="#home">Home</a>
            <a href="#browse">Browse Items</a>
            <a href="#about">About</a>
        </nav>

        <div class="nav-actions">
            <button class="wallet-btn" id="walletBtn">
                Connect Wallet
            </button>
            <button class="report-btn" id="openReport">
                + Report Item
            </button>
        </div>
    </header>

    <main>
        <section class="hero" id="home">
            <div class="hero-content">
                <span class="eyebrow">
                    <span class="live-dot"></span>
                    A smarter way to reconnect belongings
                </span>

                <h1>
                    Lost something?<br>
                    <span>Let's bring it back.</span>
                </h1>

                <p>
                    A community-powered lost and found platform.
                    Report missing belongings, discover found items,
                    and help them find their way home.
                </p>

                <div class="hero-actions">
                    <a href="#browse" class="primary-btn">
                        Explore Items →
                    </a>
                    <button class="secondary-btn" id="heroReport">
                        Report Something
                    </button>
                </div>
            </div>

            <div class="hero-visual">
                <div class="visual-circle circle-one"></div>
                <div class="visual-circle circle-two"></div>
                <div class="visual-card">
                    <span class="visual-icon">⌕</span>
                    <span class="visual-label">LOST ITEM DETECTED</span>
                    <h3>Something missing?</h3>
                    <p>Your next connection might be closer than you think.</p>
                    <div class="visual-line"></div>
                    <span class="visual-status">● Community is active</span>
                </div>
            </div>
        </section>

        <section class="stats">
            <div class="stat">
                <h2 id="totalItems">0</h2>
                <p>Reported items</p>
            </div>
            <div class="stat">
                <h2 id="openItems">0</h2>
                <p>Open reports</p>
            </div>
            <div class="stat">
                <h2 id="categoriesCount">0</h2>
                <p>Categories</p>
            </div>
        </section>

        <section class="browse-section" id="browse">
            <div class="section-heading">
                <div>
                    <span class="eyebrow">THE COMMUNITY BOARD</span>
                    <h2>Explore reported items<span>.</span></h2>
                    <p>Search through items reported by the community.</p>
                </div>
                <button class="report-btn" id="sectionReport">
                    + Report Item
                </button>
            </div>

            <div class="filters">
                <div class="search-box">
                    <span>⌕</span>
                    <input
                        type="search"
                        id="searchInput"
                        placeholder="Search item name or location..."
                    >
                </div>

                <select id="categoryFilter">
                    <option value="All">All categories</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Bags">Bags</option>
                    <option value="Documents">Documents</option>
                    <option value="Accessories">Accessories</option>
                    <option value="Other">Other</option>
                </select>
            </div>

            <div class="results-heading">
                <span id="resultsCount">0 items</span>
                <span>Latest reports</span>
            </div>

            <div class="item-grid" id="itemGrid"></div>

            <div class="empty-state" id="emptyState" hidden>
                <div>⌕</div>
                <h3>No items found</h3>
                <p>Try another search or category.</p>
            </div>
        </section>

        <section class="about-section" id="about">
            <span class="eyebrow">WHY LOSTLINK?</span>
            <h2>Lost items shouldn't<br>stay lost.</h2>
            <p>
                LostLink connects people through a transparent
                lost-and-found process. Every report and claim
                can be recorded on the blockchain.
            </p>
        </section>
    </main>

    <footer>
        <a href="#" class="logo">Lost<span>Link.</span></a>
        <p>Reconnect what matters.</p>
        <span>© 2026 LostLink</span>
    </footer>

    <div class="modal-overlay" id="modalOverlay">
        <div class="modal" id="modalContent"></div>
    </div>
`;

const grid = document.querySelector("#itemGrid");
const searchInput = document.querySelector("#searchInput");
const categoryFilter = document.querySelector("#categoryFilter");
const modalOverlay = document.querySelector("#modalOverlay");
const modalContent = document.querySelector("#modalContent");

function updateStats() {
    document.querySelector("#totalItems").textContent = items.length;

    document.querySelector("#openItems").textContent =
        items.filter(item => item.status === "Open").length;

    document.querySelector("#categoriesCount").textContent =
        new Set(items.map(item => item.category)).size;
}
async function loadItems() {
    try {
        grid.innerHTML = "<p>Loading reports from Sepolia...</p>";

        items = await getAllItems();
        const { data: details, error: detailsError } = await supabase
            .from("lost_item_details")
                        .select("blockchain_item_id, description, image_path, post_type, event_date");

        if (detailsError) {
            console.error("Could not load details:", detailsError);
        }

        items.forEach(item => {
            const row = details?.find(
                d => Number(d.blockchain_item_id) === item.id
            );
            item.description = row?.description ?? "";
            item.type = row?.post_type ?? "lost";
            if (item.type === "found") item.date = `Found on ${row.event_date}`;
            item.image = row?.image_path
                ? supabase.storage.from("lost-item-images")
                    .getPublicUrl(row.image_path).data.publicUrl
                : "";
        });
        renderItems();

        console.log("Reports loaded from Sepolia:", items);

    } catch (error) {
        console.error("Could not load blockchain reports:", error);

        grid.innerHTML = `
            <p>Unable to load reports from the blockchain.
            Please refresh and try again.</p>
        `;
    }
}
function renderItems() {
    const search = searchInput.value.toLowerCase().trim();
    const category = categoryFilter.value;

    const filteredItems = items.filter(item => {
        // Hide finished reports from the dashboard
        if (["Returned", "Cancelled"].includes(item.status)) return false;
        const matchesSearch =
            item.name.toLowerCase().includes(search) ||
            (item.location || "").toLowerCase().includes(search);

        const matchesCategory =
            category === "All" || item.category === category;

        return matchesSearch && matchesCategory;
    });

    document.querySelector("#resultsCount").textContent =
        `${filteredItems.length} items`;

    document.querySelector("#emptyState").hidden =
        filteredItems.length !== 0;

    grid.innerHTML = filteredItems.map(item => `
        <article class="item-card">
            <div class="item-image">
                ${item.image
                    ? `<img src="${escapeHTML(item.image)}" alt="" style="width:100%;height:100%;object-fit:cover">`
                    : `<span class="item-symbol">◇</span>`}
                <span class="status-tag">${escapeHTML(item.status)}</span>
            </div>

            <div class="item-info">
                <span class="item-category">
                    ${item.type === "found" ? "FOUND" : "LOST"} · ${escapeHTML(item.category)}
                </span>

                <h3>${escapeHTML(item.name)}</h3>

                <p class="item-location">
                    ◉ ${escapeHTML(item.location || "Location unknown")}
                </p>

                <div class="item-bottom">
                    <span>
                        ${item.reward !== "0.0"
                            ? `${escapeHTML(item.reward)} ETH reward`
                            : "No reward"}
                    </span>

                    <button class="details-btn" data-id="${item.id}">
                        View details →
                    </button>
                </div>
            </div>
        </article>
    `).join("");

    updateStats();
}

function openModal(content) {
    modalContent.innerHTML = content;
    modalOverlay.classList.add("active");
}

function closeModal() {
    modalOverlay.classList.remove("active");
}

function reportForm(type) {
    const found = type === "found";

    openModal(`
        <button class="close-btn" id="closeModal">×</button>
        <span class="eyebrow">COMMUNITY REPORT</span>
        <h2>Report a ${found ? "found" : "lost"} item</h2>
        <button type="button" class="switch-type-btn" data-type="${found ? "lost" : "found"}">
            ${found ? "I lost an item instead" : "I found an item instead"}
        </button>

        <form id="reportForm" data-type="${found ? "found" : "lost"}">
            <label>Item name</label>
            <input name="name" placeholder="e.g. Black laptop" required>

            <label>Category</label>
            <select name="category" required>
                <option value="">Select category</option>
                <option>Electronics</option>
                <option>Bags</option>
                <option>Documents</option>
                <option>Accessories</option>
                <option>Other</option>
            </select>

            <label>${found ? "Found location" : "Last seen location (optional)"}</label>
            <input
                name="location"
                placeholder="e.g. ASTU Library"
                ${found ? "required" : ""}
            >

            ${found ? `<label>Date found</label><input name="eventDate" type="date" required>` : ""}

            <label>Description (public)</label>
            <textarea name="description" placeholder="Describe the item..." required></textarea>

            <label>${found ? "Private details (optional)" : "Private identifying feature *"}</label>
            <textarea name="secretFeature" ${found ? "" : 'required minlength="10"'}></textarea>
            <small>Never shown in public listings.</small>

            <label for="itemPhoto">Item photo (optional, public)</label>
            <input type="file" id="itemPhoto" name="itemPhoto"
                accept="image/jpeg,image/png,image/webp">
            <small>Max 10 MB. Don't show private marks or ID numbers.</small>
            <div id="photoPreviewContainer" style="display:none">
                <img id="photoPreview" alt="Preview" style="width:100%;max-height:220px;object-fit:contain">
                <button type="button" id="removePhotoBtn">Remove photo</button>
            </div>

            ${found ? "" : `<label>Optional reward (ETH)</label>
            <input name="reward" type="number" min="0" step="any" placeholder="0">`}

            <button type="submit" class="primary-btn submit-btn">Submit Report →</button>
        </form>
    `);
}

async function showDetails(id) {
    const item = items.find(item => item.id === Number(id));
    if (!item) return;
    console.log("Item details:", item);
    console.log("Connected wallet:", walletBtn.title);
    console.log("Item owner:", item.owner);
    console.log("Item status:", item.status);
    console.log(
        "Is owner:",
        walletBtn.title.toLowerCase() === item.owner.toLowerCase()
    );
    // Get the currently connected wallet
    const walletAddress = await getWalletAddress();
    const currentAccount = walletAddress
        ? walletAddress.toLowerCase()
        : "";
    // Check whether the connected wallet owns this item
    const isOwner = currentAccount === item.owner.toLowerCase();

    // Decide which buttons to display
    let actionButtons = "";

    if (item.status === "Open" && !isOwner) {
        actionButtons = `
            <button class="claim-btn" data-id="${item.id}">
                ${item.type === "found" ? "This Is Mine →" : "I Found This Item →"}
            </button>
        `;
    }

    if (item.status === "Claim Pending" && isOwner) {
        actionButtons = `
            <button class="approve-btn review-btn" data-id="${item.id}">
                Review Finder's Response
            </button>
            `;
    }
    if (item.status === "Claim Approved" && isOwner) {
        actionButtons = `
            <p>Confirm only after the handover is done.</p>
            <button class="approve-btn review-btn" data-id="${item.id}">
                Show Contact
            </button>
            <button class="approve-btn return-btn" data-id="${item.id}">
                Confirm Return
            </button>
        `;
    }

    if (item.status === "Claim Approved" &&
        currentAccount === item.finder.toLowerCase()) {
        actionButtons = `
            <p><strong>Your response matched!</strong>
            The person who posted it will contact you.</p>
        `;
    }
        // Ignore short and very common words
    const words = (text) => text.toLowerCase().split(/\W+/)
        .filter(w => w.length > 2 && !["astu", "the", "near"].includes(w));

    const shares = (a, b) =>
    words(a || "").some(w => words(b || "").includes(w));

    const matches = item.status !== "Open" ? [] : items.filter(other =>
        other.type !== item.type &&
        other.status === "Open" &&
        other.category === item.category &&
        (shares(other.name, item.name) ||
            shares(other.location, item.location))
    );

    if (matches.length) {
        actionButtons += `<h3>Possible matches</h3>` + matches.map(m => `
            <button class="suggest-btn" data-id="${m.id}">
                ${m.type === "found" ? "FOUND" : "LOST"}:
                ${escapeHTML(m.name)}, ${escapeHTML(m.location || "Location unknown")}
            </button>
        `).join("");
    }
    if (isOwner && ["Open", "Claim Pending"].includes(item.status)) {
        actionButtons += `
            <button class="reject-btn cancel-btn" data-id="${item.id}">
                Cancel Report
            </button>
        `;
    }
    openModal(`
        <button class="close-btn" id="closeModal">×</button>

        <span class="eyebrow">ITEM DETAILS</span>
        <h2>${escapeHTML(item.name)}</h2>

        <div class="detail-list">
            <p><strong>Category:</strong> ${escapeHTML(item.category)}</p>
            <p><strong>Location:</strong> ${escapeHTML(item.location || "Location unknown")}</p>
            <p><strong>Date:</strong> ${escapeHTML(item.date)}</p>
            <p><strong>Status:</strong> ${escapeHTML(item.status)}</p>
            <p><strong>Reward:</strong> ${escapeHTML(item.reward)} ETH</p>
        </div>
        ${item.image
            ? `<img src="${escapeHTML(item.image)}" alt="Item photo" style="max-width:100%">`
            : ""}
        <p class="modal-description">
            ${escapeHTML(item.description)}
        </p>

        ${actionButtons}
    `);
}

document.querySelector("#openReport").addEventListener("click", reportForm);
document.querySelector("#heroReport").addEventListener("click", reportForm);
document.querySelector("#sectionReport").addEventListener("click", reportForm);

searchInput.addEventListener("input", renderItems);
categoryFilter.addEventListener("change", renderItems);

grid.addEventListener("click", event => {
    const button = event.target.closest(".details-btn");
    if (button) showDetails(button.dataset.id);
});

modalOverlay.addEventListener("click", event => {
    if (event.target === modalOverlay) closeModal();

    if (event.target.closest("#closeModal")) closeModal();
});


modalOverlay.addEventListener("submit", async event => {
    if (event.target.id !== "reportForm") return;

    event.preventDefault();

    const form = event.target;
    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);

    const name = formData.get("name").trim();
    const category = formData.get("category");
    const location = formData.get("location").trim();
    const description = formData.get("description").trim();
    const secretFeature = formData.get("secretFeature").trim();
    const postType = form.dataset.type;
    const eventDate = formData.get("eventDate") || "";
    const reward = formData.get("reward")?.trim() || "0";

    try {
        submitButton.disabled = true;
        submitButton.textContent = "Confirm transaction in MetaMask...";

        // 1. Submit the essential report to Sepolia
        const { receipt, itemId } = await submitLostItem(
            name,
            category,
            location,
            reward
        );

        console.log("Blockchain report successful:", itemId);

        // 2. Get the connected wallet address
        const ownerWallet = await getWalletAddress();

        // 3. Prepare the message to be signed
        const signatureData = {
            blockchain_item_id: itemId,
            owner_wallet: ownerWallet,
            item_name: name,
            category,
            location,
            description,
            secret_feature: secretFeature,
            transaction_hash: receipt.hash,
            post_type: postType,
            event_date: eventDate
        };

        const message = createReportSignatureMessage(signatureData);

        // 4. Ask MetaMask to sign the message
        submitButton.textContent = "Sign report details in MetaMask...";

        const signature = await signReportDetails(message);

        // 5. Send the signed details to the Supabase Edge Function
        submitButton.textContent = "Saving additional details...";

        const { data, error } = await supabase.functions.invoke(
            "save-lost-item-details",
            {
                body: {
                    ...signatureData,
                    signature
                }
            }
        );
        let reason = error?.message || data?.error || "Unknown";

        if (error?.context instanceof Response) {
            reason = `${error.context.status} ${await error.context.text()}`;
        }
        if (error || !data?.success) {
            console.error("Supabase save failed:", error || data);

            await loadItems();

            closeModal();
            form.reset();

            alert(
                "Your report was recorded on Sepolia, " +
                "but its additional details could not be saved.\n\n" +
                "Blockchain Item ID: " + itemId +
                "\nPlease don't submit the report again." +
                "\n\nReason: " + reason
            );

            return;
        }
                const photo = formData.get("itemPhoto");
        if (photo?.size) {
            try {
                submitButton.textContent = "Sign to upload photo...";
                const issuedAt = Date.now();
                const body = new FormData();
                body.append("item_id", itemId);
                body.append("issued_at", issuedAt);
                body.append("signature", await signReportDetails(
                    `LostLink photo upload\nItem ID: ${itemId}\nIssued: ${issuedAt}`
                ));
                body.append("image", photo);
                const upload = await supabase.functions.invoke(
                    "upload-item-image", { body }
                );
                if (upload.error) throw upload.error;
            } catch (error) {
                console.error("Photo upload failed:", error);
                alert("The report was saved, but the photo wasn't uploaded.");
            }
        }
        // 6. Refresh the application
        await loadItems();

        closeModal();
        form.reset();

        alert(
            "Your report was successfully submitted!\n\n" +
            "Blockchain Item ID: " + itemId +
            "\nTransaction: " + receipt.hash +
            "\nAdditional details saved in Supabase."
        );

        console.log("Supabase response:", data);

    } catch (error) {
        console.error("Report submission failed:", error);

        alert(
            error.message ||
            "Something went wrong while submitting your report."
        );

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Submit Report →";
    }
});


const walletBtn = document.querySelector("#walletBtn");

function showWallet(address) {
    walletBtn.textContent = address
        ? `${address.slice(0, 6)}...${address.slice(-4)}`
        : "Connect Wallet";
    walletBtn.title = address;
}

walletBtn.addEventListener("click", async () => {
    // Already connected: do nothing
    if (walletBtn.title) return;

    try {
        if (!window.ethereum) {
            throw new Error("MetaMask is not installed.");
        }

        walletBtn.disabled = true; // prevents a second request
        walletBtn.textContent = "Check MetaMask...";

        // Ask for confirmation and account choice
        await window.ethereum.request({
            method: "wallet_requestPermissions",
            params: [{ eth_accounts: {} }]
        });

        showWallet(await connectWallet());

    } catch (error) {
        console.error("Wallet connection error:", error);
        showWallet("");

        if (error.code === -32002) {
            alert("A request is already waiting. Open MetaMask to answer it.");
        } else if (error.code !== 4001) { // 4001 = cancelled
            alert(error.message || "Failed to connect wallet.");
        }

    } finally {
        walletBtn.disabled = false;
    }
});

if (window.ethereum) {
    window.ethereum.on("accountsChanged", (accounts) => {
        // Not connected yet, so nothing to reset
        if (!walletBtn.title) return;

        const sameAccount =
            accounts[0]?.toLowerCase() === walletBtn.title.toLowerCase();

        if (!sameAccount) {
            disconnectWallet();
            showWallet("");
            closeModal(); // removes the old account's buttons
        }
    });
}

loadItems();

modalOverlay.addEventListener("click", (event) => {
    const claimButton = event.target.closest(".claim-btn");
    if (!claimButton) return;
        const mine = items.find(
        i => i.id === Number(claimButton.dataset.id)
    )?.type === "found";
    openModal(`
        <button class="close-btn" id="closeModal">×</button>

        <span class="eyebrow">${mine ? "OWNER RESPONSE" : "FINDER RESPONSE"}</span>
        <h2>${mine ? "Is this your item?" : "Did you find this item?"}</h2>
        <p>Describe a unique sign or feature ${mine ? "of your item." : "of the item you have."}</p>

        <form id="claimForm" data-id="${Number(claimButton.dataset.id)}">
            <label for="claimExplanation">What unique feature does it have?</label>
            <textarea id="claimExplanation" name="explanation"
                required minlength="20" maxlength="1000" rows="5"></textarea>
                        <label>Phone or Telegram (shown only if matched)</label>
            <input name="contact" required minlength="5" maxlength="60">
            <button type="submit" class="claim-submit-btn">Send Response →</button>
        </form>
    `);
});

modalOverlay.addEventListener("submit", async (event) => {
    if (event.target.id !== "claimForm") return;
    event.preventDefault();

    const form = event.target;
    const button = form.querySelector(".claim-submit-btn");
    const itemId = Number(form.dataset.id);
    const explanation = form.elements.explanation.value.trim();
    const contact = form.elements.contact.value.trim();

    if (contact.length < 5) {
        alert("Please enter your contact details.");
        return;
    }

    if (explanation.length < 20) {
        alert("Please provide at least 20 characters.");
        return;
    }

    try {
        button.disabled = true;

        // Skip this on a retry, so the claim isn't sent twice
        if (!form.dataset.txHash) {
            button.textContent = "Confirm transaction in MetaMask...";
            const receipt = await submitItemClaim(itemId);
            form.dataset.txHash = receipt.hash;
        }

        const claim = {
            blockchain_item_id: itemId,
            finder_wallet: await getWalletAddress(),
            explanation,
            contact,
            transaction_hash: form.dataset.txHash
        };

        button.textContent = "Sign your response in MetaMask...";
        const signature = await signReportDetails(
            createClaimSignatureMessage(claim)
        );

        button.textContent = "Saving...";
        const { data, error } = await supabase.functions.invoke(
            "save-item-claim",
            { body: { ...claim, signature } }
        );

        if (error?.context instanceof Response) {
            throw new Error(
                `${error.context.status} ${await error.context.text()}`
            );
        }
        if (error || !data?.success) {
            throw new Error(error?.message || data?.error || "Save failed.");
        }

        alert("Your response was sent to the owner.");
        closeModal();
        await loadItems();

    } catch (error) {
        console.error("Finder response failed:", error);
        alert(
            (error.reason || error.shortMessage || error.message) +
            (form.dataset.txHash
                ? "\n\nYour claim is on the blockchain. Keep this window open and press the button again."
                : "")
        );

    } finally {
        button.disabled = false;
        button.textContent = form.dataset.txHash
            ? "Retry Saving →"
            : "Send Response →";
    }
});
modalOverlay.addEventListener("click", async (event) => {
    const review = event.target.closest(".review-btn");
    const decision = event.target.closest(".match-btn, .nomatch-btn");

    if (review) {
        const id = Number(review.dataset.id);
        try {
            review.disabled = true;
            const issuedAt = Date.now();
            const signature = await signReportDetails(
                `LostLink owner review\nContract: 0x69edb51ebfaf56b0e1fde97dadbd2d4c98188d81\nItem ID: ${id}\nIssued: ${issuedAt}`
            );
            const { data, error } = await supabase.functions.invoke(
                "get-claim-review",
                { body: { item_id: id, issued_at: issuedAt, signature } }
            );
            if (error?.context instanceof Response) {
                throw new Error(await error.context.text());
            }
            if (error) throw error;
            if (data.approved) {
                openModal(`
                    <button class="close-btn" id="closeModal">×</button>
                    <h2>Contact details</h2>
                    <p>${escapeHTML(data.contact ?? "Not saved")}</p>
                `);
                return;
            }

            openModal(`
                <button class="close-btn" id="closeModal">×</button>
                <h2>Compare the descriptions</h2>
                <p><strong>Your private feature:</strong><br>
                    ${escapeHTML(data.secret_feature ?? "Not saved")}</p>
                <p><strong>Finder's answer:</strong><br>
                    ${escapeHTML(data.finder_answer ?? "Not saved")}</p>
                <button class="approve-btn match-btn" data-id="${id}">Match</button>
                <button class="reject-btn nomatch-btn" data-id="${id}">Doesn't Match</button>
            `);
        } catch (error) {
            console.error("Review failed:", error);
            alert(error.message || "Could not load the review.");
            review.disabled = false;
        }
    }

    if (decision) {
        const id = Number(decision.dataset.id);
        const isMatch = decision.classList.contains("match-btn");
        try {
            decision.disabled = true;
            await (isMatch ? approveItemClaim(id) : rejectItemClaim(id));
            alert(isMatch
                ? "Matched. The claim is approved."
                : "Not a match. The item is open again.");
            closeModal();
            await loadItems();
        } catch (error) {
            console.error("Decision failed:", error);
            alert(error.shortMessage || error.message);
            decision.disabled = false;
        }
    }
});
modalOverlay.addEventListener("click", async (event) => {
    const button = event.target.closest(".return-btn");
    if (!button) return;

    try {
        button.disabled = true;
        await confirmItemReturn(Number(button.dataset.id));
        alert("Return confirmed. The item is marked Returned.");
        closeModal();
        await loadItems();
    } catch (error) {
        console.error("Confirm return failed:", error);
        alert(error.shortMessage || error.message);
        button.disabled = false;
    }
});
modalOverlay.addEventListener("click", (event) => {
    const button = event.target.closest(".switch-type-btn");
    if (button) reportForm(button.dataset.type);
});
modalOverlay.addEventListener("click", (event) => {
    const button = event.target.closest(".suggest-btn");
    if (button) showDetails(button.dataset.id);
});
modalOverlay.addEventListener("click", async (event) => {
    const button = event.target.closest(".cancel-btn");
    if (!button || !confirm("Cancel this report permanently?")) return;

    try {
        button.disabled = true;
        await cancelReport(Number(button.dataset.id));
        closeModal();
        await loadItems();
    } catch (error) {
        console.error("Cancel failed:", error);
        alert(error.shortMessage || error.message);
        button.disabled = false;
    }
});