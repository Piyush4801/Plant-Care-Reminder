/**
 * app.js
 * Frontend logic for Plant Care Reminder.
 * Handles navigation, API calls to Flask backend, form validation,
 * rendering Dashboard, My Plants, Reminders, and Edit Modal.
 */

let allPlants = [];

// Helper: get today's date in YYYY-MM-DD format
function getTodayISO() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().split("T")[0];
}

// Helper: prevent XSS when inserting user text into HTML
function escapeHtml(text) {
  if (!text) return "";
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Show toast notification (success or error)
function showToast(message, isError = false) {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = isError ? "toast error" : "toast";
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

// Navigation helper & active link highlighting
function navigateTo(sectionId) {
  const target = document.getElementById(sectionId);
  if (target) {
    target.scrollIntoView({ behavior: "smooth" });
  }
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.section === sectionId);
  });
  const navMenu = document.getElementById("nav-menu");
  navMenu.classList.remove("open");
  document.getElementById("nav-toggle").setAttribute("aria-expanded", "false");
}

// Format watering status badge text
function getWaterStatusBadge(plant) {
  if (plant.is_overdue_water) {
    const daysOver = Math.abs(plant.days_until_water);
    return `<span class="badge badge-red">Overdue by ${daysOver} day${daysOver === 1 ? "" : "s"}</span>`;
  }
  if (plant.days_until_water === 0) {
    return `<span class="badge badge-amber">Due Today</span>`;
  }
  return `<span class="badge badge-green">In ${plant.days_until_water} day${plant.days_until_water === 1 ? "" : "s"}</span>`;
}

// Load dashboard stats and all plants from Flask API
async function refreshAppData() {
  try {
    const [dashRes, plantsRes] = await Promise.all([
      fetch("/api/dashboard"),
      fetch("/api/plants"),
    ]);

    if (!dashRes.ok || !plantsRes.ok) {
      throw new Error("Failed to load plant data from server.");
    }

    const dashData = await dashRes.json();
    const plantsData = await plantsRes.json();

    allPlants = plantsData.plants || [];
    renderDashboard(dashData);
    renderPlantsGrid(allPlants);
    renderReminders(allPlants);
  } catch (err) {
    showToast(err.message || "Error connecting to backend.", true);
  }
}

// Render Dashboard counters & lists
function renderDashboard(data) {
  document.getElementById("stat-total-plants").textContent = data.total_plants ?? 0;
  document.getElementById("stat-needs-watering").textContent = data.needs_watering_count ?? 0;
  document.getElementById("stat-upcoming-watering").textContent = data.upcoming_watering_count ?? 0;

  // Update navbar badge
  const navBadge = document.getElementById("nav-reminder-badge");
  if (data.needs_watering_count > 0) {
    navBadge.textContent = data.needs_watering_count;
    navBadge.classList.remove("hidden");
  } else {
    navBadge.classList.add("hidden");
  }

  // Needs Watering & Upcoming list
  const upcomingContainer = document.getElementById("dashboard-upcoming-list");
  const combinedWaterList = [...(data.needs_watering || [])];
  (data.upcoming_watering || []).forEach((item) => {
    if (!combinedWaterList.some((p) => p.id === item.id)) {
      combinedWaterList.push(item);
    }
  });

  if (combinedWaterList.length === 0) {
    upcomingContainer.innerHTML = `<p class="empty-text">No upcoming watering reminders right now.</p>`;
  } else {
    upcomingContainer.innerHTML = combinedWaterList
      .slice(0, 4)
      .map(
        (p) => `
      <div class="mini-item">
        <div class="mini-item-left">
          <img class="mini-thumb" src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <small>Next: ${escapeHtml(p.next_watering_date)} (${escapeHtml(p.watering_frequency)})</small>
          </div>
        </div>
        ${getWaterStatusBadge(p)}
      </div>
    `
      )
      .join("");
  }

  // Recently added plants
  const recentContainer = document.getElementById("dashboard-recent-list");
  const recent = data.recently_added || [];
  if (recent.length === 0) {
    recentContainer.innerHTML = `<p class="empty-text">No plants added yet. Click "+ Add Plant" or "Load Demo Plants".</p>`;
  } else {
    recentContainer.innerHTML = recent
      .map(
        (p) => `
      <div class="mini-item">
        <div class="mini-item-left">
          <img class="mini-thumb" src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />
          <div>
            <strong>${escapeHtml(p.name)} ${p.is_demo ? '<span class="badge badge-demo">Demo</span>' : ""}</strong>
            <small>${escapeHtml(p.plant_type)} • Added ${escapeHtml(p.date_added)}</small>
          </div>
        </div>
        <span class="badge badge-green">${escapeHtml(p.watering_frequency)}</span>
      </div>
    `
      )
      .join("");
  }
}

// Render My Plants cards
function renderPlantsGrid(plants) {
  const grid = document.getElementById("plants-grid");
  const query = (document.getElementById("plant-search").value || "").trim().toLowerCase();

  const filtered = plants.filter(
    (p) =>
      p.name.toLowerCase().includes(query) ||
      p.plant_type.toLowerCase().includes(query)
  );

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state-box">
        <h3>${plants.length === 0 ? "Your garden is empty!" : "No matching plants found"}</h3>
        <p>${
          plants.length === 0
            ? "Add your first plant below or load demo plants from the Dashboard."
            : "Try a different search term."
        }</p>
        ${
          plants.length === 0
            ? `<a href="#add-plant" class="btn btn-primary" onclick="navigateTo('add-plant')">+ Add Your First Plant</a>`
            : ""
        }
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (p) => `
    <article class="plant-card">
      <div class="plant-card-img-wrap">
        <img
          src="${escapeHtml(p.image_url)}"
          alt="${escapeHtml(p.name)}"
          onerror="this.src='/static/images/default-plant.svg'"
        />
        <div class="plant-card-badges">
          ${getWaterStatusBadge(p)}
          ${p.is_demo ? '<span class="badge badge-demo">Demo</span>' : ""}
        </div>
      </div>
      <div class="plant-card-body">
        <h3 class="plant-card-title">${escapeHtml(p.name)}</h3>
        <div class="plant-card-type">${escapeHtml(p.plant_type)} • ${escapeHtml(p.watering_frequency)}</div>
        <div class="plant-meta">
          <span>💧 <strong>Last Watered:</strong> ${escapeHtml(p.last_watered_date)}</span>
          <span>📅 <strong>Next Watering:</strong> ${escapeHtml(p.next_watering_date)}</span>
          ${
            p.fertilizer_reminder_date
              ? `<span>🌾 <strong>Fertilizer:</strong> ${escapeHtml(p.fertilizer_reminder_date)}</span>`
              : ""
          }
        </div>
        ${p.notes ? `<p class="plant-notes">${escapeHtml(p.notes)}</p>` : ""}
        <div class="plant-card-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal(${p.id})">
            ✏️ Edit
          </button>
          <button type="button" class="btn btn-danger btn-sm" onclick="openDeleteModal(${p.id})">
            🗑️ Delete
          </button>
        </div>
      </div>
    </article>
  `
    )
    .join("");
}

// Render Reminders Section (Watering + Fertilizer)
function renderReminders(plants) {
  const wateringList = document.getElementById("watering-reminders-list");
  const fertList = document.getElementById("fertilizer-reminders-list");
  const wateringBadge = document.getElementById("watering-count-badge");
  const fertBadge = document.getElementById("fertilizer-count-badge");

  // Plants that need watering (overdue or due today) + upcoming sorted soonest first
  const dueWatering = plants
    .filter((p) => p.needs_watering_today)
    .sort((a, b) => a.days_until_water - b.days_until_water);

  wateringBadge.textContent = `${dueWatering.length} due`;

  if (dueWatering.length === 0) {
    wateringList.innerHTML = `<p class="empty-text">All caught up! No plants need watering today. 🌿</p>`;
  } else {
    wateringList.innerHTML = dueWatering
      .map(
        (p) => `
      <div class="reminder-item ${p.is_overdue_water ? "overdue" : ""}">
        <div class="reminder-info">
          <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" onerror="this.src='/static/images/default-plant.svg'" />
          <div>
            <h4>${escapeHtml(p.name)} ${getWaterStatusBadge(p)}</h4>
            <p>Due: ${escapeHtml(p.next_watering_date)} • ${escapeHtml(p.watering_frequency)}</p>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="markAsWatered(${p.id})">
          💧 Mark as Watered
        </button>
      </div>
    `
      )
      .join("");
  }

  // Upcoming & Overdue Fertilizer reminders
  const fertPlants = plants
    .filter((p) => p.fertilizer_reminder_date)
    .sort((a, b) => a.days_until_fertilizer - b.days_until_fertilizer);

  fertBadge.textContent = `${fertPlants.length} scheduled`;

  if (fertPlants.length === 0) {
    fertList.innerHTML = `<p class="empty-text">No fertilizer reminders scheduled yet.</p>`;
  } else {
    fertList.innerHTML = fertPlants
      .map((p) => {
        const isOver = p.is_overdue_fertilizer;
        const statusBadge = isOver
          ? `<span class="badge badge-red">Overdue</span>`
          : p.days_until_fertilizer === 0
          ? `<span class="badge badge-amber">Due Today</span>`
          : `<span class="badge badge-green">In ${p.days_until_fertilizer} day${
              p.days_until_fertilizer === 1 ? "" : "s"
            }</span>`;

        return `
        <div class="reminder-item ${isOver ? "overdue" : ""}">
          <div class="reminder-info">
            <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" onerror="this.src='/static/images/default-plant.svg'" />
            <div>
              <h4>${escapeHtml(p.name)} ${statusBadge}</h4>
              <p>Fertilizer Date: ${escapeHtml(p.fertilizer_reminder_date)}</p>
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal(${p.id})">
            Update Date
          </button>
        </div>
      `;
      })
      .join("");
  }
}

// Validate plant form inputs on client side
function validatePlantForm(payload) {
  if (!payload.name.trim()) return "Please enter the Plant Name.";
  if (!payload.plant_type.trim()) return "Please enter the Plant Type.";
  if (!payload.date_added) return "Please select Date Added.";
  if (!payload.watering_frequency) return "Please select a Watering Frequency.";
  if (!payload.last_watered_date) return "Please select Last Watered Date.";
  return null;
}

// Reset Add Plant form to defaults
function resetAddForm() {
  const today = getTodayISO();
  setTimeout(() => {
    document.getElementById("date-added").value = today;
    document.getElementById("last-watered").value = today;
    document.getElementById("plant-image-url").value = "/static/images/default-plant.svg";
    document.getElementById("form-error-msg").classList.add("hidden");
    document.querySelectorAll("#add-preset-images .preset-btn").forEach((btn, idx) => {
      btn.classList.toggle("active", idx === 0);
    });
  }, 0);
}

// Handle Add Plant submission
async function handleAddPlant(event) {
  event.preventDefault();
  const errorBox = document.getElementById("form-error-msg");
  errorBox.classList.add("hidden");

  const payload = {
    name: document.getElementById("plant-name").value,
    plant_type: document.getElementById("plant-type").value,
    image_url: document.getElementById("plant-image-url").value,
    date_added: document.getElementById("date-added").value,
    watering_frequency: document.getElementById("watering-frequency").value,
    last_watered_date: document.getElementById("last-watered").value,
    fertilizer_reminder_date: document.getElementById("fertilizer-date").value,
    notes: document.getElementById("plant-notes").value,
  };

  const validationError = validatePlantForm(payload);
  if (validationError) {
    errorBox.textContent = validationError;
    errorBox.classList.remove("hidden");
    return;
  }

  try {
    const res = await fetch("/api/plants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || "Could not save plant.";
      errorBox.classList.remove("hidden");
      return;
    }

    showToast(data.message || "Plant saved!");
    document.getElementById("add-plant-form").reset();
    resetAddForm();
    await refreshAppData();
    navigateTo("my-plants");
  } catch (err) {
    errorBox.textContent = "Network error while saving plant.";
    errorBox.classList.remove("hidden");
  }
}

// Handle image upload in Add Plant form
async function handleImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append("image", file);

  try {
    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Image upload failed.", true);
      return;
    }
    document.getElementById("plant-image-url").value = data.image_url;
    document.querySelectorAll("#add-preset-images .preset-btn").forEach((b) => b.classList.remove("active"));
    showToast("Image uploaded successfully!");
  } catch (err) {
    showToast("Error uploading image.", true);
  }
}

// Mark plant as watered today
async function markAsWatered(plantId) {
  try {
    const res = await fetch(`/api/plants/${plantId}/water`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not update watering date.", true);
      return;
    }
    showToast(data.message || "Plant marked as watered!");
    await refreshAppData();
  } catch (err) {
    showToast("Network error while updating watering status.", true);
  }
}

let pendingDeleteId = null;

// Open in-app Delete Confirmation Modal (avoids browser confirm() blocking)
function openDeleteModal(plantId) {
  const plant = allPlants.find((p) => p.id === plantId);
  if (!plant) return;

  pendingDeleteId = plantId;
  document.getElementById("delete-modal-text").textContent =
    `Are you sure you want to delete "${plant.name}"? This action cannot be undone.`;
  document.getElementById("delete-modal").classList.remove("hidden");
}

function closeDeleteModal() {
  pendingDeleteId = null;
  document.getElementById("delete-modal").classList.add("hidden");
}

// Confirm and delete plant
async function confirmDeletePlant() {
  if (!pendingDeleteId) return;
  const plantId = pendingDeleteId;

  try {
    const res = await fetch(`/api/plants/${plantId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not delete plant.", true);
      return;
    }
    closeDeleteModal();
    showToast(data.message || "Plant deleted.");
    await refreshAppData();
  } catch (err) {
    showToast("Network error while deleting plant.", true);
  }
}

// Open Edit Modal with existing plant details
function openEditModal(plantId) {
  const plant = allPlants.find((p) => p.id === plantId);
  if (!plant) return;

  document.getElementById("edit-plant-id").value = plant.id;
  document.getElementById("edit-plant-name").value = plant.name;
  document.getElementById("edit-plant-type").value = plant.plant_type;
  document.getElementById("edit-date-added").value = plant.date_added;
  document.getElementById("edit-watering-frequency").value = plant.watering_frequency;
  document.getElementById("edit-last-watered").value = plant.last_watered_date;
  document.getElementById("edit-fertilizer-date").value = plant.fertilizer_reminder_date || "";
  document.getElementById("edit-plant-image-url").value = plant.image_url;
  document.getElementById("edit-plant-notes").value = plant.notes || "";
  document.getElementById("edit-error-msg").classList.add("hidden");

  document.getElementById("edit-modal").classList.remove("hidden");
}

function closeEditModal() {
  document.getElementById("edit-modal").classList.add("hidden");
}

// Handle Edit Plant form submit
async function handleEditPlant(event) {
  event.preventDefault();
  const plantId = document.getElementById("edit-plant-id").value;
  const errorBox = document.getElementById("edit-error-msg");
  errorBox.classList.add("hidden");

  const payload = {
    name: document.getElementById("edit-plant-name").value,
    plant_type: document.getElementById("edit-plant-type").value,
    image_url: document.getElementById("edit-plant-image-url").value,
    date_added: document.getElementById("edit-date-added").value,
    watering_frequency: document.getElementById("edit-watering-frequency").value,
    last_watered_date: document.getElementById("edit-last-watered").value,
    fertilizer_reminder_date: document.getElementById("edit-fertilizer-date").value,
    notes: document.getElementById("edit-plant-notes").value,
  };

  const validationError = validatePlantForm(payload);
  if (validationError) {
    errorBox.textContent = validationError;
    errorBox.classList.remove("hidden");
    return;
  }

  try {
    const res = await fetch(`/api/plants/${plantId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || "Could not update plant.";
      errorBox.classList.remove("hidden");
      return;
    }

    showToast(data.message || "Plant updated!");
    closeEditModal();
    await refreshAppData();
  } catch (err) {
    errorBox.textContent = "Network error while updating plant.";
    errorBox.classList.remove("hidden");
  }
}

// Load clearly marked Demo Plants into SQLite
async function loadDemoData() {
  try {
    const res = await fetch("/api/demo-data", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not load demo plants.", true);
      return;
    }
    showToast(data.message || "Demo plants loaded!");
    await refreshAppData();
  } catch (err) {
    showToast("Error loading demo plants.", true);
  }
}

// Theme Toggle (Light / Dark Mode)
function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  const icon = document.getElementById("theme-toggle-icon");
  const label = document.getElementById("theme-toggle-label");
  if (icon && label) {
    icon.textContent = isDark ? "☀️" : "🌙";
    label.textContent = isDark ? "Light" : "Dark";
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = current === "dark" ? "light" : "dark";
  localStorage.setItem("plant-care-theme", next);
  applyTheme(next);
}

// Initialize event listeners when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  // Load saved theme preference
  const savedTheme = localStorage.getItem("plant-care-theme") || "light";
  applyTheme(savedTheme);
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  const today = getTodayISO();
  document.getElementById("date-added").value = today;
  document.getElementById("last-watered").value = today;

  // Mobile menu toggle
  const navToggle = document.getElementById("nav-toggle");
  const navMenu = document.getElementById("nav-menu");
  navToggle.addEventListener("click", () => {
    const isOpen = navMenu.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });

  // Nav links click
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      navigateTo(link.dataset.section);
    });
  });

  // Preset plant image buttons
  document.querySelectorAll("#add-preset-images .preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#add-preset-images .preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("plant-image-url").value = btn.dataset.img;
    });
  });

  // Forms & search
  document.getElementById("add-plant-form").addEventListener("submit", handleAddPlant);
  document.getElementById("edit-plant-form").addEventListener("submit", handleEditPlant);
  document.getElementById("plant-image-file").addEventListener("change", handleImageUpload);
  document.getElementById("plant-search").addEventListener("input", () => renderPlantsGrid(allPlants));

  // Initial load from SQLite
  refreshAppData();
});
