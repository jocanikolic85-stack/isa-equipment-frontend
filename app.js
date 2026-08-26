const API = "http://localhost:8080/api";

let currentToken = localStorage.getItem("accessToken");
let currentRole = localStorage.getItem("role");

async function apiRequest(endpoint, options = {}) {
    options.headers = {
        ...(options.headers || {}),
        "Content-Type": "application/json"
    };

    if (currentToken) {
        options.headers["Authorization"] = "Bearer " + currentToken;
    }

    let response = await fetch(API + endpoint, options);

    if ((response.status === 401 || response.status === 403) && localStorage.getItem("refreshToken")) {
        const refreshResponse = await fetch(API + "/auth/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: localStorage.getItem("refreshToken") })
        });

        if (refreshResponse.ok) {
            const data = await refreshResponse.json();
            currentToken = data.accessToken;
            localStorage.setItem("accessToken", currentToken);
            options.headers["Authorization"] = "Bearer " + currentToken;
            response = await fetch(API + endpoint, options);
        } else {
            handleLogout();
            throw new Error("Sesija je istekla. Molimo prijavite se ponovo.");
        }
    }

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Greška pri komunikaciji");
    }

    return response.status === 204 ? null : response.json();
}

async function handleLogin() {
    const usernameInput = document.getElementById("inputUsername").value.trim();
    const passwordInput = document.getElementById("inputPassword").value.trim();
    const loginMsg = document.getElementById("loginMsg");

    loginMsg.textContent = "";

    try {
        const response = await fetch(API + "/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: usernameInput, password: passwordInput })
        });

        if (!response.ok) {
            throw new Error("Pogrešno korisničko ime ili lozinka!");
        }

        const data = await response.json();
        currentToken = data.accessToken;
        currentRole = data.role;

        localStorage.setItem("accessToken", currentToken);
        localStorage.setItem("refreshToken", data.refreshToken);
        localStorage.setItem("role", currentRole);

        showApp();
    } catch (err) {
        loginMsg.textContent = err.message;
    }
}

function handleLogout() {
    localStorage.clear();
    currentToken = null;
    currentRole = null;
    location.reload();
}

async function showApp() {
    document.getElementById("loginCard").classList.add("hidden");
    document.getElementById("appView").classList.remove("hidden");
    document.getElementById("btnLogout").classList.remove("hidden");

    const roleBadge = document.getElementById("userRoleBadge");
    roleBadge.textContent = "Uloga: " + currentRole;

    const adminCard = document.getElementById("adminCard");
    if (currentRole === "ADMIN") {
        adminCard.classList.remove("hidden");
    } else {
        adminCard.classList.add("hidden");
    }

    await loadDropdowns();
    await loadEquipmentTable();
}

async function loadDropdowns() {
    try {
        const categories = await apiRequest("/categories");
        const locations = await apiRequest("/locations");

        const catSelect = document.getElementById("selectCat");
        const locSelect = document.getElementById("selectLoc");

        if (categories && categories.length > 0) {
            catSelect.innerHTML = categories.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
        }

        if (locations && locations.length > 0) {
            locSelect.innerHTML = locations.map(l => `<option value="${l.id}">${l.name}</option>`).join("");
        }
    } catch (err) {
        console.error("Greška menija:", err);
    }
}

async function loadEquipmentTable() {
    const tbody = document.getElementById("tableBody");
    try {
        const list = await apiRequest("/equipment");

        if (!list || list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Nema opreme u bazi.</td></tr>`;
            return;
        }

        tbody.innerHTML = list.map(item => `
            <tr>
                <td><strong>${item.inventoryNumber}</strong></td>
                <td>${item.name}</td>
                <td>${item.manufacturer || "-"}</td>
                <td>${item.model || "-"}</td>
                <td>${item.purchasePrice ? item.purchasePrice + " €" : "-"}</td>
                <td><span class="badge bg-${item.status === 'AVAILABLE' ? 'success' : 'warning'}">${item.status}</span></td>
                <td>${item.category ? item.category.name : "-"}</td>
                <td>${item.location ? item.location.name : "-"}</td>
                <td>
                    ${currentRole === "ADMIN" 
                        ? `<button class="btn btn-sm btn-danger" onclick="handleDeleteEquipment(${item.id})">Obriši</button>` 
                        : `<span class="text-muted small">Samo čitanje</span>`
                    }
                </td>
            </tr>
        `).join("");
    } catch (err) {
        console.error("Greška tabele:", err);
    }
}

async function handleAddEquipment() {
    const inv = document.getElementById("inputInv").value.trim();
    const name = document.getElementById("inputName").value.trim();
    const maker = document.getElementById("inputMaker").value.trim();
    const model = document.getElementById("inputModel").value.trim();
    const price = document.getElementById("inputPrice").value.trim();
    const catId = document.getElementById("selectCat").value;
    const locId = document.getElementById("selectLoc").value;
    const status = document.getElementById("selectStatus").value;

    if (!inv || !name) {
        alert("Molimo unesite Inventarski broj i Naziv!");
        return;
    }

    const payload = {
        inventoryNumber: inv,
        name: name,
        manufacturer: maker || null,
        model: model || null,
        purchasePrice: price ? Number(price) : 0.0,
        status: status,
        category: { id: Number(catId) },
        location: { id: Number(locId) }
    };

    try {
        await apiRequest("/equipment", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        document.getElementById("inputInv").value = "";
        document.getElementById("inputName").value = "";
        document.getElementById("inputMaker").value = "";
        document.getElementById("inputModel").value = "";
        document.getElementById("inputPrice").value = "";

        await loadEquipmentTable();
        alert("Uspešno sačuvano!");
    } catch (err) {
        alert("Greška: " + err.message);
    }
}

async function handleDeleteEquipment(id) {
    if (!confirm("Obriši opremu?")) return;
    try {
        await apiRequest("/equipment/" + id, { method: "DELETE" });
        await loadEquipmentTable();
    } catch (err) {
        alert("Greška pri brisanju: " + err.message);
    }
}

if (currentToken && currentRole) {
    showApp();
}
