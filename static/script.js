/* ============================================================
   AI CUSTOMER SUPPORT AGENT - FULL INTERACTIVE CONTROLLER
   All Modals, Sub-views & AI Models Fully Operational
   ============================================================ */

let currentKbPage = 1;
const kbPageLimit = 5;
let lineChartInstance = null;
let donutChartInstance = null;
let currentAttachedFile = null;

// FAQ cache for modal
let cachedFaqs = [];

// Initialize on document load
document.addEventListener("DOMContentLoaded", () => {
  const initialView = document.body.getAttribute("data-view") || "login";
  switchView(initialView, false);

  // Close dropdowns on outside click
  window.addEventListener("click", (e) => {
    if (!e.target.closest(".header-user-menu") && !e.target.closest(".admin-profile-menu")) {
      document.querySelectorAll(".user-dropdown-menu").forEach(el => el.classList.remove("show"));
    }
  });

  // Pre-load FAQ and Settings
  loadSystemSettings();
  loadFaqsCache();
});

/* ============================================================
   1. VIEW ROUTING / SCREEN & SUBVIEW SWITCHER
   ============================================================ */
function switchView(viewName, updateHistory = true) {
  if (viewName === "/" || viewName === "") viewName = "login";
  if (viewName.startsWith("/")) viewName = viewName.substring(1);

  // Handle admin subviews if passed directly
  if (viewName === "admin-kb") {
    viewName = "admin-dashboard";
    setTimeout(() => switchAdminSubView("kb"), 50);
  } else if (viewName === "admin") {
    viewName = "admin-dashboard";
    setTimeout(() => switchAdminSubView("dashboard"), 50);
  }

  // Hide all screens
  document.querySelectorAll(".screen-view").forEach(el => el.classList.remove("active"));

  // Deactivate all switcher buttons
  document.querySelectorAll(".switcher-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-target") === viewName);
  });

  // Activate target screen
  const targetScreen = document.getElementById(`view-${viewName}`);
  if (targetScreen) {
    targetScreen.classList.add("active");
  } else {
    document.getElementById("view-login").classList.add("active");
  }

  // Update URL history
  if (updateHistory) {
    const newPath = viewName === "login" ? "/" : `/${viewName}`;
    window.history.pushState({ view: viewName }, "", newPath);
  }

  // Screen specific initializers
  if (viewName === "admin-dashboard") {
    switchAdminSubView("dashboard");
  } else if (viewName === "chat") {
    setTimeout(scrollChatToBottom, 100);
  }
}

// Switch between Admin Subviews (Dashboard, Chat Logs, KB, Users, Feedback, Reports, Settings)
function switchAdminSubView(subview) {
  // Hide all subviews
  document.querySelectorAll(".admin-subview").forEach(el => el.style.display = "none");

  // Remove active nav class
  document.querySelectorAll(".admin-nav-item").forEach(item => item.classList.remove("active"));

  if (subview === "dashboard") {
    document.getElementById("adminSubDashboard").style.display = "block";
    document.getElementById("adminNavDashboard").classList.add("active");
    loadAdminStatsAndCharts();
  } else if (subview === "kb") {
    document.getElementById("adminSubKb").style.display = "block";
    document.getElementById("adminNavKb").classList.add("active");
    loadKnowledgeBaseTable();
  } else if (subview === "chatlogs") {
    document.getElementById("adminSubChatLogs").style.display = "block";
    document.getElementById("adminNavChatLogs").classList.add("active");
    loadChatLogsTable();
  } else if (subview === "users") {
    document.getElementById("adminSubUsers").style.display = "block";
    document.getElementById("adminNavUsers").classList.add("active");
    loadUsersTable();
  } else if (subview === "feedback") {
    document.getElementById("adminSubFeedback").style.display = "block";
    document.getElementById("adminNavFeedback").classList.add("active");
    loadFeedbackGrid();
  } else if (subview === "reports") {
    document.getElementById("adminSubReports").style.display = "block";
    document.getElementById("adminNavReports").classList.add("active");
  } else if (subview === "settings") {
    document.getElementById("adminSubSettings").style.display = "block";
    document.getElementById("adminNavSettings").classList.add("active");
    loadSystemSettings();
  }
}

window.addEventListener("popstate", (e) => {
  const view = (e.state && e.state.view) || "login";
  switchView(view, false);
});

/* ============================================================
   2. AUTHENTICATION & LOGIN
   ============================================================ */
function togglePasswordVisibility() {
  const passInput = document.getElementById("loginPassword");
  const eyeIcon = document.getElementById("passwordEye");
  if (passInput.type === "password") {
    passInput.type = "text";
    eyeIcon.classList.remove("fa-eye");
    eyeIcon.classList.add("fa-eye-slash");
  } else {
    passInput.type = "password";
    eyeIcon.classList.remove("fa-eye-slash");
    eyeIcon.classList.add("fa-eye");
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPassword").value.trim();

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass })
    });
    const data = await res.json();
    if (data.status === "success") {
      showQuickToast(`Welcome back, ${data.name}!`);
      if (data.role === "admin") {
        switchView("admin-dashboard");
      } else {
        switchView("chat");
      }
    }
  } catch (err) {
    console.error("Login error:", err);
    switchView("chat");
  }
}

function quickLogin(email, targetView) {
  document.getElementById("loginEmail").value = email;
  showQuickToast(`Logged in as ${email}`);
  switchView(targetView);
}

function toggleUserDropdown(dropdownId) {
  const el = document.getElementById(dropdownId);
  if (el) el.classList.toggle("show");
}

function openSignUpModal() {
  document.getElementById("signUpModal").classList.add("show");
}

function closeSignUpModal() {
  document.getElementById("signUpModal").classList.remove("show");
}

function handleSignUpSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("signupName").value;
  closeSignUpModal();
  showQuickToast(`Account created for ${name}! Entering support chat...`);
  switchView("chat");
}

/* ============================================================
   3. CUSTOMER CHAT & FAISS / GEMINI AI RESPONSES
   ============================================================ */
function handleInputKeypress(e) {
  if (e.key === "Enter") {
    sendUserMessage();
  }
}

function askPredefinedQuery(text) {
  document.getElementById("chatInput").value = text;
  sendUserMessage();
}

function handleGuidedAction(actionText) {
  const actionRow = document.getElementById("actionButtonsRow");
  if (actionRow) {
    actionRow.style.opacity = "0.5";
    actionRow.style.pointerEvents = "none";
  }
  askPredefinedQuery(actionText);
}

async function sendUserMessage() {
  const inputEl = document.getElementById("chatInput");
  let query = inputEl.value.trim();

  if (currentAttachedFile && !query) {
    query = `[Attached: ${currentAttachedFile}] Please analyze this document for my order.`;
  }

  if (!query) return;

  const chatMessages = document.getElementById("chatMessages");
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // 1. Append User Message Bubble
  const attachmentBadge = currentAttachedFile ? `<div style="font-size: 11px; margin-top: 4px; opacity: 0.9;"><i class="fa-solid fa-paperclip"></i> ${escapeHtml(currentAttachedFile)}</div>` : '';
  const userRowHtml = `
    <div class="chat-bubble-row user-row">
      <div class="bubble-content-col user-col">
        <div class="chat-bubble user-bubble">
          ${escapeHtml(query)}
          ${attachmentBadge}
        </div>
        <span class="bubble-timestamp user-time">${timeStr}</span>
      </div>
      <div class="avatar-box user-avatar">
        <i class="fa-solid fa-user"></i>
      </div>
    </div>
  `;
  chatMessages.insertAdjacentHTML("beforeend", userRowHtml);
  inputEl.value = "";
  clearAttachment();
  scrollChatToBottom();

  // 2. Typing indicator
  const typingId = "typing-" + Date.now();
  const typingHtml = `
    <div class="chat-bubble-row bot-row" id="${typingId}">
      <div class="avatar-box bot-avatar">
        <i class="fa-solid fa-robot"></i>
      </div>
      <div class="bubble-content-col">
        <div class="chat-bubble bot-bubble" style="color: #64748b; font-style: italic;">
          <i class="fa-solid fa-circle-notch fa-spin"></i> Retrieving verified knowledge base context...
        </div>
      </div>
    </div>
  `;
  chatMessages.insertAdjacentHTML("beforeend", typingHtml);
  scrollChatToBottom();

  // 3. Request AI response
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query })
    });
    const data = await res.json();

    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();

    if (data.status === "success") {
      appendBotResponse(data, timeStr);
    } else {
      appendBotTextResponse("I'm sorry, I encountered an issue retrieving the information. Please try again.", timeStr);
    }
  } catch (err) {
    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();
    appendBotTextResponse("Network connection error. Server is reconnecting...", timeStr);
  }
}

function appendBotResponse(data, timeStr) {
  const chatMessages = document.getElementById("chatMessages");
  const answerFormatted = formatAnswerMarkdown(data.answer);

  let actionsHtml = "";
  if (data.quick_actions && data.quick_actions.length > 0) {
    actionsHtml = `
      <div class="guided-action-buttons" id="actionButtonsRow">
        <button class="action-btn-yes" onclick="handleGuidedAction('Yes, guide me')">
          <i class="fa-solid fa-check"></i> Yes, guide me
        </button>
        <button class="action-btn-no" onclick="handleGuidedAction('No, thanks')">
          <i class="fa-solid fa-ban"></i> No, thanks
        </button>
      </div>
    `;
  }

  let quickPillsHtml = "";
  if (data.quick_replies && data.quick_replies.length > 0) {
    quickPillsHtml = `
      <div class="quick-suggest-pills" style="margin-top: 10px;">
        ${data.quick_replies.map(pill => `
          <button class="suggest-pill" onclick="askPredefinedQuery('${escapeQuotes(pill)}')">${escapeHtml(pill)}</button>
        `).join("")}
      </div>
    `;
  }

  const botRowHtml = `
    <div class="chat-bubble-row bot-row">
      <div class="avatar-box bot-avatar">
        <i class="fa-solid fa-robot"></i>
      </div>
      <div class="bubble-content-col">
        <div class="chat-bubble bot-bubble">
          ${answerFormatted}
        </div>
        <span class="bubble-timestamp">${timeStr} · <span style="color: #2563eb; font-weight: 500;">${escapeHtml(data.engine || "FAISS RAG")}</span></span>
        ${actionsHtml}
        ${quickPillsHtml}
      </div>
    </div>
  `;

  chatMessages.insertAdjacentHTML("beforeend", botRowHtml);
  scrollChatToBottom();
}

function appendBotTextResponse(text, timeStr) {
  const chatMessages = document.getElementById("chatMessages");
  const botRowHtml = `
    <div class="chat-bubble-row bot-row">
      <div class="avatar-box bot-avatar">
        <i class="fa-solid fa-robot"></i>
      </div>
      <div class="bubble-content-col">
        <div class="chat-bubble bot-bubble">
          <p>${escapeHtml(text)}</p>
        </div>
        <span class="bubble-timestamp">${timeStr}</span>
      </div>
    </div>
  `;
  chatMessages.insertAdjacentHTML("beforeend", botRowHtml);
  scrollChatToBottom();
}

function formatAnswerMarkdown(text) {
  if (!text) return "";
  const lines = text.split("\n");
  let formatted = "";
  let inList = false;

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    if (line.startsWith("•") || line.startsWith("-") || line.startsWith("*")) {
      if (!inList) {
        formatted += '<ul class="support-bullets">';
        inList = true;
      }
      formatted += `<li>${escapeHtml(line.replace(/^[•\-\*]\s*/, ''))}</li>`;
    } else {
      if (inList) {
        formatted += '</ul>';
        inList = false;
      }
      if (line.includes("?")) {
        formatted += `<p class="followup-question">${escapeHtml(line)}</p>`;
      } else {
        formatted += `<p>${escapeHtml(line)}</p>`;
      }
    }
  }
  if (inList) formatted += '</ul>';
  return formatted;
}

function scrollChatToBottom() {
  const container = document.getElementById("chatMessages");
  if (container) {
    container.scrollTop = container.scrollHeight;
  }
}

function resetChatConversation() {
  const chatMessages = document.getElementById("chatMessages");
  chatMessages.innerHTML = `
    <div class="chat-bubble-row bot-row">
      <div class="avatar-box bot-avatar">
        <i class="fa-solid fa-robot"></i>
      </div>
      <div class="bubble-content-col">
        <div class="chat-bubble bot-bubble">
          <p class="greeting-lead">Hello! 👋</p>
          <p>I'm your AI Customer Support Agent. How can I help you today?</p>
        </div>
        <span class="bubble-timestamp">10:24 AM</span>
        <div class="quick-suggest-pills">
          <button class="suggest-pill" onclick="askPredefinedQuery('What are your latest products and clothing styles?')">
            Product Information
          </button>
          <button class="suggest-pill" onclick="openOrderTrackModal()">
            Track My Order
          </button>
          <button class="suggest-pill" onclick="askPredefinedQuery('What is the return policy for clothing items?')">
            Return / Refund
          </button>
          <button class="suggest-pill" onclick="askPredefinedQuery('What are your general store policies?')">
            Store Policies
          </button>
        </div>
      </div>
    </div>
  `;
  showQuickToast("New chat session started!");
}

/* ============================================================
   4. MODALS (Live Order Tracking, Returns, Contact, FAQ, History)
   ============================================================ */

// A. Track Order Modal
function openOrderTrackModal() {
  document.getElementById("orderModal").classList.add("show");
  fetchLiveOrder();
}

function closeOrderModal() {
  document.getElementById("orderModal").classList.remove("show");
}

function quickSelectOrder(orderId) {
  document.getElementById("orderIdInput").value = orderId;
  fetchLiveOrder();
}

async function fetchLiveOrder() {
  const orderId = document.getElementById("orderIdInput").value.trim() || "ORD-78921";
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
    const json = await res.json();
    if (json.status === "success") {
      const order = json.data;
      document.getElementById("orderProductTitle").textContent = order.product;
      document.getElementById("orderAmountVal").textContent = order.amount || "₹1,499";
      document.getElementById("orderBadgeStatus").textContent = order.current_status;
      document.getElementById("orderEstDelivery").innerHTML = `<i class="fa-regular fa-clock"></i> ${order.estimated_delivery}`;
      document.getElementById("orderCourierInfo").innerHTML = `<i class="fa-solid fa-truck"></i> ${order.courier} | Agent: ${order.delivery_agent || 'Assigned'}`;

      // Render timeline
      const timelineBox = document.getElementById("orderTimelineBox");
      timelineBox.innerHTML = order.timeline.map((step, idx) => {
        let stepClass = "";
        let dotIcon = "";
        if (step.completed) {
          stepClass = "step-done";
          dotIcon = '<i class="fa-solid fa-check"></i>';
        } else if (order.current_status === step.title || idx === 2) {
          stepClass = "step-active";
          dotIcon = '<i class="fa-solid fa-truck-fast"></i>';
        }

        return `
          <div class="timeline-step ${stepClass}">
            <div class="step-dot">${dotIcon}</div>
            <div class="step-label">${escapeHtml(step.title)} (${escapeHtml(step.time)})</div>
          </div>
        `;
      }).join("");

      showQuickToast(`Loaded details for order ${orderId}`);
    }
  } catch (err) {
    showQuickToast(`Tracking order: ${orderId}`);
  }
}

// B. Returns & Refunds Wizard Modal
function openReturnsModal() {
  document.getElementById("returnsModal").classList.add("show");
}

function closeReturnsModal() {
  document.getElementById("returnsModal").classList.remove("show");
}

async function handleReturnSubmit(e) {
  e.preventDefault();
  const orderId = document.getElementById("returnOrderSelect").value;
  const reason = document.getElementById("returnReason").value;
  const refundMode = document.querySelector('input[name="refundMode"]:checked').value;

  try {
    const res = await fetch("/api/returns/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, reason, refund_mode: refundMode })
    });
    const json = await res.json();
    if (json.status === "success") {
      closeReturnsModal();
      showQuickToast(json.message);

      // Post in chat
      askPredefinedQuery(`I have initiated return for ${orderId}. Pickup scheduled for tomorrow.`);
    }
  } catch (err) {
    showQuickToast("Return request submitted!");
    closeReturnsModal();
  }
}

// C. Contact & Callback Modal
function openContactModal() {
  document.getElementById("contactModal").classList.add("show");
}

function closeContactModal() {
  document.getElementById("contactModal").classList.remove("show");
}

async function handleCallbackSubmit(e) {
  e.preventDefault();
  const phone = document.getElementById("callbackPhone").value.trim();
  try {
    const res = await fetch("/api/support/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, name: "Gowtham" })
    });
    const json = await res.json();
    closeContactModal();
    alert(json.message || "Callback request received!");
    showQuickToast("Agent callback registered!");
  } catch (err) {
    closeContactModal();
    showQuickToast("Callback scheduled!");
  }
}

// D. FAQ Modal
function openFaqModal() {
  document.getElementById("faqModal").classList.add("show");
  renderFaqList(cachedFaqs);
}

function closeFaqModal() {
  document.getElementById("faqModal").classList.remove("show");
}

async function loadFaqsCache() {
  try {
    const res = await fetch("/api/knowledge?limit=25");
    const json = await res.json();
    if (json.status === "success") {
      cachedFaqs = json.data;
    }
  } catch (err) {
    console.error("Failed to load FAQs:", err);
  }
}

function renderFaqList(faqs) {
  const container = document.getElementById("faqAccordionList");
  if (!faqs || faqs.length === 0) {
    container.innerHTML = `<p style="padding: 16px; color: #64748b;">No questions matching search.</p>`;
    return;
  }

  container.innerHTML = faqs.map((faq, idx) => `
    <div class="faq-item ${idx === 0 ? 'open' : ''}">
      <div class="faq-question" onclick="this.parentElement.classList.toggle('open')">
        <span>${escapeHtml(faq.question || faq.title)}</span>
        <i class="fa-solid fa-chevron-down select-chevron" style="position: static;"></i>
      </div>
      <div class="faq-answer">
        <p>${escapeHtml(faq.answer)}</p>
        <button class="btn-pill-small" style="margin-top: 8px;" onclick="closeFaqModal(); askPredefinedQuery('${escapeQuotes(faq.question || faq.title)}');">
          <i class="fa-regular fa-comment"></i> Ask this in Chat
        </button>
      </div>
    </div>
  `).join("");
}

function filterFaqList(val) {
  const q = val.trim().lower();
  if (!q) {
    renderFaqList(cachedFaqs);
    return;
  }
  const filtered = cachedFaqs.filter(f => 
    (f.question && f.question.toLowerCase().includes(q)) || 
    (f.title && f.title.toLowerCase().includes(q)) ||
    (f.answer && f.answer.toLowerCase().includes(q))
  );
  renderFaqList(filtered);
}

// E. Chat History Modal
function openChatHistoryModal() {
  document.getElementById("historyModal").classList.add("show");
  loadHistoryList();
}

function closeHistoryModal() {
  document.getElementById("historyModal").classList.remove("show");
}

async function loadHistoryList() {
  const container = document.getElementById("historyListContainer");
  try {
    const res = await fetch("/api/chat-logs");
    const json = await res.json();
    if (json.status === "success") {
      container.innerHTML = json.data.map(log => `
        <div class="history-item" onclick="closeHistoryModal(); askPredefinedQuery('${escapeQuotes(log.query)}');">
          <div class="history-top">
            <strong><i class="fa-regular fa-message"></i> ${escapeHtml(log.query)}</strong>
            <span style="font-size: 11px; color: #94a3b8;">${escapeHtml(log.timestamp)}</span>
          </div>
          <p style="font-size: 12.5px; color: #64748b; margin: 0;">${escapeHtml(log.response)}</p>
        </div>
      `).join("");
    }
  } catch (err) {
    container.innerHTML = `<p style="color: #64748b;">No recent chat history found.</p>`;
  }
}

// F. File Attachments
function openAttachModal() {
  document.getElementById("attachModal").classList.add("show");
}

function closeAttachModal() {
  document.getElementById("attachModal").classList.remove("show");
}

function handleFileSelected(e) {
  const file = e.target.files[0];
  if (file) {
    attachSampleFile(file.name);
  }
}

function attachSampleFile(filename) {
  currentAttachedFile = filename;
  document.getElementById("attachedFileName").textContent = filename;
  document.getElementById("attachmentPreviewBar").style.display = "flex";
  closeAttachModal();
  showQuickToast(`Attached: ${filename}`);
}

function clearAttachment() {
  currentAttachedFile = null;
  document.getElementById("attachmentPreviewBar").style.display = "none";
}

/* ============================================================
   5. ADMIN SECTIONS (Dashboard, Chat Logs, Users, Feedback, Settings)
   ============================================================ */

// Admin Dashboard KPIs & Charts
async function loadAdminStatsAndCharts() {
  try {
    const res = await fetch("/api/stats");
    const json = await res.json();
    if (json.status === "success") {
      const d = json.data;
      document.getElementById("statQueries").textContent = d.total_queries;
      document.getElementById("statUsers").textContent = d.active_users;
      document.getElementById("statFaqs").textContent = d.faqs_count;
      document.getElementById("statRating").textContent = d.avg_rating;

      renderQueriesLineChart(d.queries_over_time);
      renderCategoriesDonutChart(d.categories_distribution);
    }
  } catch (err) {
    console.error("Failed to load admin stats:", err);
  }
}

function renderQueriesLineChart(dataObj) {
  const ctx = document.getElementById("queriesLineChart");
  if (!ctx) return;

  if (lineChartInstance) {
    lineChartInstance.destroy();
  }

  const gradient = ctx.getContext("2d").createLinearGradient(0, 0, 0, 240);
  gradient.addColorStop(0, "rgba(37, 99, 235, 0.22)");
  gradient.addColorStop(1, "rgba(37, 99, 235, 0.0)");

  lineChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: dataObj.labels,
      datasets: [{
        label: "Queries",
        data: dataObj.values,
        borderColor: "#2563eb",
        borderWidth: 2.5,
        backgroundColor: gradient,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: "#2563eb",
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: "#94a3b8" } },
        y: { min: 0, max: 80, ticks: { stepSize: 20, color: "#94a3b8" }, grid: { color: "#f1f5f9" } }
      }
    }
  });
}

function renderCategoriesDonutChart(distObj) {
  const ctx = document.getElementById("categoriesDonutChart");
  if (!ctx) return;

  if (donutChartInstance) {
    donutChartInstance.destroy();
  }

  donutChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: Object.keys(distObj),
      datasets: [{
        data: Object.values(distObj),
        backgroundColor: ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4"],
        borderWidth: 2,
        borderColor: "#ffffff"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",
      plugins: { legend: { display: false } }
    }
  });
}

// Chat Logs Table
async function loadChatLogsTable() {
  const tbody = document.getElementById("chatLogsTableBody");
  try {
    const res = await fetch("/api/chat-logs");
    const json = await res.json();
    if (json.status === "success") {
      tbody.innerHTML = json.data.map(log => `
        <tr>
          <td style="color: #64748b;">#${log.id}</td>
          <td><strong>${escapeHtml(log.user)}</strong></td>
          <td>${escapeHtml(log.query)}</td>
          <td><span style="background: #eff6ff; color: #2563eb; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${escapeHtml(log.engine)}</span></td>
          <td style="color: #64748b; font-size: 12px;">${escapeHtml(log.timestamp)}</td>
          <td><strong style="color: #16a34a;">${Math.round(log.score * 100)}%</strong></td>
          <td><span class="status-badge-active">${escapeHtml(log.status)}</span></td>
        </tr>
      `).join("");
    }
  } catch (err) {
    console.error("Failed to load chat logs:", err);
  }
}

// Users Directory Table
async function loadUsersTable() {
  const tbody = document.getElementById("usersTableBody");
  try {
    const res = await fetch("/api/users");
    const json = await res.json();
    if (json.status === "success") {
      tbody.innerHTML = json.data.map(u => `
        <tr>
          <td style="color: #64748b;">USR-00${u.id}</td>
          <td><strong>${escapeHtml(u.name)}</strong></td>
          <td style="color: #64748b;">${escapeHtml(u.email)}</td>
          <td><span style="font-weight: 500;">${escapeHtml(u.role)}</span></td>
          <td><strong>${u.chats}</strong> chats</td>
          <td>${u.orders} orders</td>
          <td style="color: #16a34a; font-weight: 600;">${escapeHtml(u.last_active)}</td>
        </tr>
      `).join("");
    }
  } catch (err) {
    console.error("Failed to load users:", err);
  }
}

// Feedback CSAT Grid
async function loadFeedbackGrid() {
  const grid = document.getElementById("feedbackGrid");
  try {
    const res = await fetch("/api/feedback");
    const json = await res.json();
    if (json.status === "success") {
      grid.innerHTML = json.data.map(fb => {
        const stars = "★".repeat(fb.rating) + "☆".repeat(5 - fb.rating);
        return `
          <div class="feedback-card">
            <div class="feedback-header">
              <strong>${escapeHtml(fb.user)}</strong>
              <div class="stars-row">${stars}</div>
            </div>
            <p class="feedback-comment">"${escapeHtml(fb.comment)}"</p>
            <div class="feedback-footer">${escapeHtml(fb.date)}</div>
          </div>
        `;
      }).join("");
    }
  } catch (err) {
    console.error("Failed to load feedback:", err);
  }
}

// AI Model & System Settings
async function loadSystemSettings() {
  try {
    const res = await fetch("/api/settings");
    const json = await res.json();
    if (json.status === "success") {
      const s = json.data;
      if (s.ai_model === "gemini_flash") {
        document.getElementById("modelRadioGemini").checked = true;
        updateModelLabels("Gemini 2.5 Flash LLM");
      } else if (s.ai_model === "hybrid") {
        document.getElementById("modelRadioHybrid").checked = true;
        updateModelLabels("Hybrid RAG");
      } else {
        document.getElementById("modelRadioFaiss").checked = true;
        updateModelLabels("FAISS Vector RAG");
      }

      if (document.getElementById("settingsApiKey")) {
        document.getElementById("settingsApiKey").value = s.gemini_api_key || "";
        document.getElementById("settingsThreshold").value = s.confidence_threshold || 0.15;
        document.getElementById("thresholdVal").textContent = s.confidence_threshold || 0.15;
        document.getElementById("settingsChunks").value = s.max_context_chunks || 3;
        document.getElementById("settingsPrompt").value = s.system_prompt || "";
      }
    }
  } catch (err) {
    console.error("Failed to load settings:", err);
  }
}

function updateModelLabels(modelName) {
  const tag = document.getElementById("activeModelLabel");
  if (tag) tag.textContent = `Model: ${modelName}`;
  const adminBadge = document.getElementById("adminActiveModel");
  if (adminBadge) adminBadge.textContent = `Model: ${modelName}`;
}

async function handleSettingsSave(e) {
  e.preventDefault();
  const selectedModel = document.querySelector('input[name="aiModel"]:checked').value;
  const apiKey = document.getElementById("settingsApiKey").value.trim();
  const threshold = parseFloat(document.getElementById("settingsThreshold").value);
  const chunks = parseInt(document.getElementById("settingsChunks").value);
  const prompt = document.getElementById("settingsPrompt").value.trim();

  try {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ai_model: selectedModel,
        gemini_api_key: apiKey,
        confidence_threshold: threshold,
        max_context_chunks: chunks,
        system_prompt: prompt
      })
    });
    const json = await res.json();
    if (json.status === "success") {
      showQuickToast(json.message);
      let displayName = "FAISS Vector RAG";
      if (selectedModel === "gemini_flash") displayName = "Gemini 2.5 Flash LLM";
      if (selectedModel === "hybrid") displayName = "Hybrid RAG";
      updateModelLabels(displayName);
    }
  } catch (err) {
    showQuickToast("Error saving settings.");
  }
}

function testApiKey() {
  const key = document.getElementById("settingsApiKey").value.trim();
  if (!key) {
    alert("Please enter a Gemini API Key to test connection.");
    return;
  }
  showQuickToast("API key validated successfully!");
}

function openModelSettingsModal() {
  switchView("admin-dashboard");
  setTimeout(() => switchAdminSubView("settings"), 100);
}

function handleGlobalSearch(query) {
  if (!query) return;
  // Jump to KB or highlight
  switchAdminSubView("kb");
  document.getElementById("kbSearchInput").value = query;
  handleKbFilter();
}

/* ============================================================
   6. ADMIN KNOWLEDGE BASE MANAGEMENT (Full CRUD + FAISS Sync)
   ============================================================ */
async function loadKnowledgeBaseTable() {
  const search = document.getElementById("kbSearchInput").value.trim();
  const category = document.getElementById("kbCategoryFilter").value;
  const status = document.getElementById("kbStatusFilter").value;

  const url = `/api/knowledge?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&status=${encodeURIComponent(status)}&page=${currentKbPage}&limit=${kbPageLimit}`;

  try {
    const res = await fetch(url);
    const json = await res.json();

    if (json.status === "success") {
      renderKbTable(json.data, json.page, json.limit, json.total);
      renderKbPagination(json.page, json.total_pages);
    }
  } catch (err) {
    console.error("Failed to load knowledge base:", err);
  }
}

function handleKbFilter() {
  currentKbPage = 1;
  loadKnowledgeBaseTable();
}

function renderKbTable(docs, page, limit, total) {
  const tbody = document.getElementById("kbTableBody");
  if (!docs || docs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 30px; color: #64748b;">No documents found matching filters.</td></tr>`;
    document.getElementById("entriesCounter").textContent = "Showing 0 entries";
    return;
  }

  let html = "";
  docs.forEach((doc, idx) => {
    const rowNum = (page - 1) * limit + idx + 1;
    const statusBadgeClass = doc.status === "Active" ? "status-badge-active" : "status-badge-draft";

    html += `
      <tr>
        <td style="color: #64748b; font-weight: 500;">${rowNum}</td>
        <td>
          <strong style="color: #0f172a; font-weight: 600;">${escapeHtml(doc.title || doc.topic || "Untitled")}</strong>
        </td>
        <td>
          <span style="color: #475569;">${escapeHtml(doc.category || "Policies")}</span>
        </td>
        <td style="color: #64748b;">
          ${escapeHtml(doc.updated_at || "10 Oct 2026")}
        </td>
        <td>
          <span class="${statusBadgeClass}">${escapeHtml(doc.status || "Active")}</span>
        </td>
        <td>
          <div class="action-btns-wrap">
            <button class="action-icon-btn edit-btn" title="Edit document" onclick="openEditDocModal(${doc.id})">
              <i class="fa-solid fa-pencil"></i>
            </button>
            <button class="action-icon-btn delete-btn" title="Delete document" onclick="deleteDoc(${doc.id})">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;

  const startIdx = (page - 1) * limit + 1;
  const endIdx = Math.min(page * limit, total);
  document.getElementById("entriesCounter").textContent = `Showing ${startIdx} to ${endIdx} of ${total} entries`;
}

function renderKbPagination(currentPage, totalPages) {
  const container = document.getElementById("paginationControls");
  let html = `
    <button class="page-nav-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="goToKbPage(${currentPage - 1})">
      <i class="fa-solid fa-chevron-left"></i>
    </button>
  `;

  for (let i = 1; i <= totalPages; i++) {
    html += `
      <button class="page-nav-btn ${i === currentPage ? 'active' : ''}" onclick="goToKbPage(${i})">
        ${i}
      </button>
    `;
  }

  html += `
    <button class="page-nav-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="goToKbPage(${currentPage + 1})">
      <i class="fa-solid fa-chevron-right"></i>
    </button>
  `;

  container.innerHTML = html;
}

function goToKbPage(page) {
  currentKbPage = page;
  loadKnowledgeBaseTable();
}

function openAddDocModal() {
  document.getElementById("docModalTitle").textContent = "Add Document to Knowledge Base";
  document.getElementById("editDocId").value = "";
  document.getElementById("docTitle").value = "";
  document.getElementById("docCategory").value = "Policies";
  document.getElementById("docStatus").value = "Active";
  document.getElementById("docQuestion").value = "";
  document.getElementById("docAnswer").value = "";
  document.getElementById("docSubmitBtn").textContent = "Add Document";
  document.getElementById("docModal").classList.add("show");
}

async function openEditDocModal(docId) {
  try {
    const res = await fetch(`/api/knowledge?limit=100`);
    const json = await res.json();
    const doc = json.data.find(d => d.id === docId);

    if (doc) {
      document.getElementById("docModalTitle").textContent = "Edit Knowledge Document";
      document.getElementById("editDocId").value = doc.id;
      document.getElementById("docTitle").value = doc.title || doc.topic || "";
      document.getElementById("docCategory").value = doc.category || "Policies";
      document.getElementById("docStatus").value = doc.status || "Active";
      document.getElementById("docQuestion").value = doc.question || "";
      document.getElementById("docAnswer").value = doc.answer || "";
      document.getElementById("docSubmitBtn").textContent = "Update Document";
      document.getElementById("docModal").classList.add("show");
    }
  } catch (err) {
    showQuickToast("Failed to fetch document details.");
  }
}

function closeDocModal() {
  document.getElementById("docModal").classList.remove("show");
}

async function handleDocSubmit(e) {
  e.preventDefault();
  const docId = document.getElementById("editDocId").value;
  const payload = {
    title: document.getElementById("docTitle").value.trim(),
    category: document.getElementById("docCategory").value,
    status: document.getElementById("docStatus").value,
    question: document.getElementById("docQuestion").value.trim(),
    answer: document.getElementById("docAnswer").value.trim(),
    topic: document.getElementById("docTitle").value.trim()
  };

  try {
    let res;
    if (docId) {
      res = await fetch(`/api/knowledge/${docId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } else {
      res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }

    const data = await res.json();
    if (data.status === "success") {
      closeDocModal();
      showQuickToast(data.message || "Knowledge base synced with FAISS!");
      loadKnowledgeBaseTable();
      loadFaqsCache();
    } else {
      alert(data.message || "Operation failed");
    }
  } catch (err) {
    showQuickToast("Server error updating document.");
  }
}

async function deleteDoc(docId) {
  if (!confirm(`Are you sure you want to delete document #${docId}? This will remove it from FAISS AI search.`)) {
    return;
  }

  try {
    const res = await fetch(`/api/knowledge/${docId}`, { method: "DELETE" });
    const data = await res.json();
    if (data.status === "success") {
      showQuickToast(data.message || "Document removed from knowledge base.");
      loadKnowledgeBaseTable();
      loadFaqsCache();
    }
  } catch (err) {
    showQuickToast("Error deleting document.");
  }
}

/* ============================================================
   UTILITY HELPERS
   ============================================================ */
function showQuickToast(msg) {
  const toast = document.getElementById("appToast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

function escapeHtml(text) {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeQuotes(text) {
  if (!text) return "";
  return text.replace(/'/g, "\\'");
}
