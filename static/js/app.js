/* =========================================
   Motorcycle Ordering System — MVP Script
   ========================================= */

const state = {
    products: [],
    orders: [],
    selectedId: null,
};

/* ---------- Utilities ---------- */

const $ = (selector) => document.querySelector(selector);

const peso = (value) => "PHP " + Number(value).toLocaleString();

function stockBadge(stock) {
    if (stock <= 0) return `<span class="stock-badge out">Out of stock</span>`;
    if (stock <= 3) return `<span class="stock-badge low">Only ${stock} left</span>`;
    return `<span class="stock-badge">${stock} in stock</span>`;
}

/* ---------- Toasts ---------- */

function toast({ type = "info", title, message, duration = 3500 }) {
    const container = $("#toasts");
    const node = document.createElement("div");
    node.className = `toast ${type}`;

    const icons = { success: "✓", error: "✕", info: "ℹ" };

    node.innerHTML = `
        <div class="toast-icon">${icons[type] || icons.info}</div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            ${message ? `<div class="toast-message">${message}</div>` : ""}
        </div>
    `;

    container.appendChild(node);

    setTimeout(() => {
        node.classList.add("closing");
        setTimeout(() => node.remove(), 200);
    }, duration);
}

/* ---------- Confirm Modal ---------- */

function confirmAction({ title, message, confirmText = "Confirm", cancelText = "Cancel" }) {
    return new Promise((resolve) => {
        const backdrop = $("#modal");
        $("#modal-title").textContent = title;
        $("#modal-message").textContent = message;
        $("#modal-confirm").textContent = confirmText;
        $("#modal-cancel").textContent = cancelText;
        backdrop.classList.add("show");

        const cleanup = (result) => {
            backdrop.classList.remove("show");
            $("#modal-confirm").onclick = null;
            $("#modal-cancel").onclick = null;
            backdrop.onclick = null;
            resolve(result);
        };

        $("#modal-confirm").onclick = () => cleanup(true);
        $("#modal-cancel").onclick = () => cleanup(false);
        backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(false); };
    });
}

/* ---------- Data ---------- */

async function fetchJson(url, options) {
    const response = await fetch(url, options);
    return response.json();
}

async function loadProducts() {
    try {
        state.products = await fetchJson("/products");
        if (!state.selectedId && state.products.length > 0) {
            state.selectedId = state.products[0].id;
        }
        renderProducts();
        renderOrderForm();
    } catch (err) {
        toast({ type: "error", title: "Failed to load products", message: err.message });
    }
}

async function loadOrders() {
    try {
        state.orders = await fetchJson("/orders");
        renderOrders();
        renderStats();
    } catch (err) {
        toast({ type: "error", title: "Failed to load orders", message: err.message });
    }
}

/* ---------- Rendering: Stats ---------- */

function renderStats() {
    const totalOrders = state.orders.length;
    const totalRevenue = state.orders.reduce((sum, o) => {
        const amount = Number(String(o.total_amount).replace(/[^\d.]/g, "")) || 0;
        return sum + amount;
    }, 0);
    const totalStock = state.products.reduce((sum, p) => sum + (p.stock || 0), 0);

    $("#stat-orders").textContent = totalOrders;
    $("#stat-stock").textContent = totalStock;
    $("#stat-revenue").textContent = peso(totalRevenue);
}

/* ---------- Rendering: Products ---------- */

function renderProducts() {
    const box = $("#products");

    if (!state.products.length) {
        box.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">🏍️</div>
                <div class="empty-state-title">No motorcycles available</div>
                <div>Please add products to the database.</div>
            </div>
        `;
        return;
    }

    box.innerHTML = state.products.map((product) => `
        <div class="product-card ${state.selectedId === product.id ? "active" : ""}"
             data-id="${product.id}">
            <img class="product-image" src="${product.image}" alt="${product.name}"
                 onerror="this.style.background='#172a4a';this.src='';">
            <div class="product-body">
                <div class="product-brand">${product.brand}</div>
                <div class="product-name">${product.name}</div>
                <div class="product-meta">
                    <div class="product-price">${peso(product.price)}</div>
                    ${stockBadge(product.stock)}
                </div>
            </div>
        </div>
    `).join("");

    box.querySelectorAll(".product-card").forEach((card) => {
        card.addEventListener("click", () => {
            state.selectedId = Number(card.dataset.id);
            renderProducts();
            renderOrderForm();
        });
    });

    renderStats();
}

/* ---------- Rendering: Order Form ---------- */

function getSelectedProduct() {
    return state.products.find((p) => p.id === state.selectedId) || null;
}

function renderOrderForm() {
    const product = getSelectedProduct();
    const preview = $("#preview");
    const submitBtn = $("#submit-btn");
    const qtyInput = $("#qty");

    if (!product) {
        preview.innerHTML = `
            <div class="empty-state" style="padding: 24px 16px;">
                <div class="empty-state-icon">🛒</div>
                <div class="empty-state-title">Select a motorcycle</div>
                <div>Pick a bike from the list to start your order.</div>
            </div>
        `;
        submitBtn.disabled = true;
        updateSummary(null);
        return;
    }

    preview.innerHTML = `
        <div class="selected-preview">
            <img src="${product.image}" alt="${product.name}"
                 onerror="this.style.background='#1f3054';this.src='';">
            <div class="info">
                <div class="name">${product.name}</div>
                <div class="sub">${product.brand} · Code: ${product.product_code}</div>
            </div>
        </div>
    `;

    const maxQty = Math.max(1, product.stock);
    qtyInput.max = maxQty;
    if (Number(qtyInput.value) > maxQty) qtyInput.value = maxQty;
    if (Number(qtyInput.value) < 1 || isNaN(Number(qtyInput.value))) qtyInput.value = 1;

    submitBtn.disabled = product.stock <= 0;
    submitBtn.textContent = product.stock <= 0 ? "Out of stock" : "Place Order";

    updateSummary(product);
}

function updateSummary(product) {
    const qty = Math.max(1, parseInt($("#qty").value, 10) || 1);
    const unit = product ? product.price : 0;
    const total = unit * qty;

    $("#sum-unit").textContent = peso(unit);
    $("#sum-qty").textContent = qty;
    $("#sum-total").textContent = peso(total);
}

/* ---------- Rendering: Orders ---------- */

function renderOrders() {
    const list = $("#orders");

    if (!state.orders.length) {
        list.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📦</div>
                <div class="empty-state-title">No orders yet</div>
                <div>Your placed orders will appear here.</div>
            </div>
        `;
        return;
    }

    list.innerHTML = state.orders.map((order) => `
        <div class="order-card">
            <div class="order-top">
                <div>
                    <h3 class="order-title">${order.product_name}</h3>
                    <div class="order-id">${order.order_id}</div>
                </div>
                <div style="display:flex; gap:8px; align-items:center;">
                    <span class="status-badge">${order.status}</span>
                    <button class="btn btn-danger-soft" data-order="${order.order_id}">
                        Cancel
                    </button>
                </div>
            </div>
            <div class="order-details">
                <div>
                    <div class="order-detail-label">Quantity</div>
                    <div class="order-detail-value">${order.quantity}</div>
                </div>
                <div>
                    <div class="order-detail-label">Total</div>
                    <div class="order-detail-value">${order.total_amount}</div>
                </div>
                <div>
                    <div class="order-detail-label">Product ID</div>
                    <div class="order-detail-value">${order.product_id}</div>
                </div>
                <div>
                    <div class="order-detail-label">Date</div>
                    <div class="order-detail-value">${order.date}</div>
                </div>
            </div>
        </div>
    `).join("");

    list.querySelectorAll("[data-order]").forEach((btn) => {
        btn.addEventListener("click", () => cancelOrder(btn.dataset.order));
    });
}

/* ---------- Actions ---------- */

async function submitOrder() {
    const product = getSelectedProduct();
    if (!product) return;

    const quantity = parseInt($("#qty").value, 10);
    const submitBtn = $("#submit-btn");
    submitBtn.disabled = true;
    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = "Placing order...";

    try {
        const data = await fetchJson("/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ product_id: product.id, quantity }),
        });

        if (data.status === "Success") {
            toast({
                type: "success",
                title: "Order placed!",
                message: `${data.product_name} × ${data.quantity} — ${data.total_amount}`,
            });
            $("#qty").value = 1;
        } else {
            toast({
                type: "error",
                title: "Could not place order",
                message: data.message || "Something went wrong.",
            });
        }
    } catch (err) {
        toast({ type: "error", title: "Network error", message: err.message });
    } finally {
        submitBtn.textContent = originalLabel;
        await Promise.all([loadProducts(), loadOrders()]);
    }
}

async function cancelOrder(orderId) {
    const ok = await confirmAction({
        title: "Cancel this order?",
        message: "The order will be removed and the stock will be restored.",
        confirmText: "Yes, cancel",
        cancelText: "Keep order",
    });

    if (!ok) return;

    try {
        const data = await fetchJson("/cancel_order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ order_id: orderId }),
        });

        if (data.status === "Success") {
            toast({ type: "success", title: "Order cancelled", message: data.message });
        } else {
            toast({ type: "error", title: "Cancel failed", message: data.message });
        }
    } catch (err) {
        toast({ type: "error", title: "Network error", message: err.message });
    } finally {
        await Promise.all([loadProducts(), loadOrders()]);
    }
}

/* ---------- Quantity Controls ---------- */

function setupQtyControls() {
    const qtyInput = $("#qty");

    $("#qty-minus").addEventListener("click", () => {
        const current = parseInt(qtyInput.value, 10) || 1;
        qtyInput.value = Math.max(1, current - 1);
        updateSummary(getSelectedProduct());
    });

    $("#qty-plus").addEventListener("click", () => {
        const product = getSelectedProduct();
        const max = product ? Math.max(1, product.stock) : 1;
        const current = parseInt(qtyInput.value, 10) || 1;
        qtyInput.value = Math.min(max, current + 1);
        updateSummary(product);
    });

    qtyInput.addEventListener("input", () => updateSummary(getSelectedProduct()));
}

/* ---------- Boot ---------- */

document.addEventListener("DOMContentLoaded", () => {
    setupQtyControls();
    $("#submit-btn").addEventListener("click", submitOrder);
    loadProducts();
    loadOrders();
});
