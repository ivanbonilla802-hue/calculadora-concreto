"use strict";

const STORAGE_KEY = "quincena-clara:v1";
const CATEGORIES = [
  "Alimentación",
  "Vivienda",
  "Transporte",
  "Internet",
  "Cuido",
  "Servicios",
  "Salud",
  "Educación",
  "Entretenimiento",
  "Otros",
];
const currencyFormatter = new Intl.NumberFormat("es-NI", {
  style: "currency",
  currency: "NIO",
  maximumFractionDigits: 2,
});
const dateFormatter = new Intl.DateTimeFormat("es-NI", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat("es-NI", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const salaryForm = document.querySelector("#salary-form");
const salaryInput = document.querySelector("#salary");
const movementForm = document.querySelector("#movement-form");
const movementTypeInput = document.querySelector("#movement-type");
const movementDateInput = document.querySelector("#movement-date");
const resetButton = document.querySelector("#reset-button");
const resetDialog = document.querySelector("#reset-dialog");
const movementList = document.querySelector("#movement-list");
const historyList = document.querySelector("#history-list");
const toast = document.querySelector("#toast");

let appState = loadState();
let toastTimeout;

function emptyState() {
  return { salary: 0, movements: [], history: [] };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return emptyState();

    const parsed = JSON.parse(saved);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Number.isFinite(parsed.salary) ||
      parsed.salary < 0 ||
      !Array.isArray(parsed.movements) ||
      !Array.isArray(parsed.history)
    ) {
      throw new Error("Los datos guardados no tienen el formato esperado.");
    }

    return {
      salary: parsed.salary,
      movements: parsed.movements.filter(isValidMovement),
      history: parsed.history.filter(isValidHistory),
    };
  } catch (error) {
    window.setTimeout(() => showToast(`No se pudieron cargar tus datos: ${error.message}`), 0);
    return emptyState();
  }
}

function isValidMovement(movement) {
  return Boolean(
    movement &&
      typeof movement.id === "string" &&
      (movement.type === "income" || movement.type === "expense") &&
      typeof movement.concept === "string" &&
      Number.isFinite(movement.amount) &&
      movement.amount > 0 &&
      CATEGORIES.includes(movement.category) &&
      isValidDateString(movement.date),
  );
}

function isValidHistory(entry) {
  return Boolean(
    entry &&
      typeof entry.id === "string" &&
      typeof entry.savedAt === "string" &&
      Number.isFinite(entry.salary) &&
      entry.salary >= 0 &&
      Array.isArray(entry.movements) &&
      entry.movements.every(isValidMovement),
  );
}

function isValidDateString(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime());
}

function persistState(nextState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    appState = nextState;
    render();
    return true;
  } catch (error) {
    showToast(`No se pudieron guardar los cambios: ${error.message}`);
    return false;
  }
}

function formatCurrency(value) {
  return currencyFormatter.format(value);
}

function formatDate(value) {
  return dateFormatter.format(new Date(`${value}T12:00:00`));
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sumByType(movements, type) {
  return movements.reduce((total, movement) => total + (movement.type === type ? movement.amount : 0), 0);
}

function totalsFor(movements, salary) {
  const otherIncome = sumByType(movements, "income");
  const expenses = sumByType(movements, "expense");
  const income = salary + otherIncome;
  return { income, expenses, balance: income - expenses, otherIncome };
}

function render() {
  const totals = totalsFor(appState.movements, appState.salary);
  salaryInput.value = appState.salary ? String(appState.salary) : "";
  document.querySelector("#total-income").textContent = formatCurrency(totals.income);
  document.querySelector("#total-expenses").textContent = formatCurrency(totals.expenses);

  const balanceElement = document.querySelector("#balance");
  balanceElement.textContent = formatCurrency(totals.balance);
  balanceElement.classList.toggle("is-negative", totals.balance < 0);

  const budgetPercent = totals.income > 0 ? (totals.expenses / totals.income) * 100 : 0;
  const displayPercent = Math.round(budgetPercent);
  const progress = document.querySelector("#budget-progress");
  document.querySelector("#budget-percent").textContent = `${displayPercent}%`;
  progress.setAttribute("aria-valuenow", String(Math.min(100, displayPercent)));
  progress.setAttribute("aria-valuetext", `${displayPercent}% del presupuesto utilizado`);
  progress.classList.toggle("is-over", budgetPercent > 100);
  document.querySelector("#budget-progress-bar").style.width = `${Math.min(100, Math.max(0, budgetPercent))}%`;

  renderMovements();
  renderHistory();
}

function renderMovements() {
  movementList.replaceChildren();
  resetButton.disabled = appState.movements.length === 0;

  if (appState.movements.length === 0) {
    movementList.append(createEmptyState("Aún no hay movimientos", "Agrega tu primer ingreso o gasto para ver aquí el resumen de tu quincena."));
    return;
  }

  const sortedMovements = [...appState.movements].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  for (const movement of sortedMovements) {
    const row = document.createElement("article");
    row.className = `transaction${movement.type === "income" ? " is-income" : ""}`;

    const main = document.createElement("div");
    main.className = "transaction-main";
    const mark = document.createElement("span");
    mark.className = "transaction-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = movement.type === "income" ? "↗" : "↘";

    const copy = document.createElement("div");
    copy.className = "transaction-copy";
    const concept = document.createElement("strong");
    concept.textContent = movement.concept;
    const meta = document.createElement("div");
    meta.className = "transaction-meta";
    const category = document.createElement("span");
    category.className = "category-chip";
    category.textContent = movement.category;
    const date = document.createElement("span");
    date.textContent = formatDate(movement.date);
    meta.append(category, date);
    copy.append(concept, meta);
    main.append(mark, copy);

    const end = document.createElement("div");
    end.className = "transaction-end";
    const amount = document.createElement("strong");
    amount.className = "transaction-amount";
    amount.textContent = `${movement.type === "income" ? "+" : "−"}${formatCurrency(movement.amount)}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-button";
    remove.setAttribute("aria-label", `Eliminar ${movement.type === "income" ? "ingreso" : "gasto"}: ${movement.concept}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => removeMovement(movement.id));
    end.append(amount, remove);
    row.append(main, end);
    movementList.append(row);
  }
}

function createEmptyState(title, message) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const icon = document.createElement("span");
  icon.className = "empty-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "✳";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const description = document.createElement("p");
  description.textContent = message;
  empty.append(icon, heading, description);
  return empty;
}

function renderHistory() {
  historyList.replaceChildren();
  document.querySelector("#history-count").textContent = String(appState.history.length);
  if (appState.history.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "Cuando guardes una quincena, aparecerá aquí con su resumen y movimientos.";
    historyList.append(empty);
    return;
  }

  const entries = [...appState.history].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  for (const entry of entries) historyList.append(createHistoryItem(entry));
}

function createHistoryItem(entry) {
  const details = document.createElement("details");
  details.className = "history-item";
  const summary = document.createElement("summary");
  const titleLine = document.createElement("div");
  titleLine.className = "history-title-line";
  const title = document.createElement("strong");
  title.textContent = "Quincena guardada";
  const savedDate = document.createElement("span");
  savedDate.className = "history-date";
  savedDate.textContent = dateTimeFormatter.format(new Date(entry.savedAt));
  titleLine.append(title, savedDate);

  const metrics = document.createElement("span");
  metrics.className = "history-summary";
  const count = document.createElement("span");
  count.textContent = `${entry.movements.length} ${entry.movements.length === 1 ? "movimiento" : "movimientos"}`;
  const expenses = document.createElement("strong");
  expenses.textContent = formatCurrency(sumByType(entry.movements, "expense"));
  metrics.append(count, expenses);
  summary.append(titleLine, metrics);

  const detail = document.createElement("div");
  detail.className = "history-detail";
  const totals = totalsFor(entry.movements, entry.salary);
  const totalsLine = document.createElement("div");
  totalsLine.className = "history-totals";
  totalsLine.append(
    createHistoryMetric("Salario", formatCurrency(entry.salary)),
    createHistoryMetric("Otros ingresos", formatCurrency(totals.otherIncome)),
    createHistoryMetric("Gastos", formatCurrency(totals.expenses)),
    createHistoryMetric("Saldo", formatCurrency(totals.balance)),
  );

  const movementRows = document.createElement("div");
  movementRows.className = "history-movements";
  const sorted = [...entry.movements].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  for (const movement of sorted) {
    const row = document.createElement("div");
    row.className = "history-row";
    const label = document.createElement("span");
    label.textContent = `${movement.type === "income" ? "Ingreso" : "Gasto"} · ${movement.concept} · ${movement.category} · ${formatDate(movement.date)}`;
    const amount = document.createElement("strong");
    amount.textContent = `${movement.type === "income" ? "+" : "−"}${formatCurrency(movement.amount)}`;
    row.append(label, amount);
    movementRows.append(row);
  }

  const actions = document.createElement("div");
  actions.className = "history-actions";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "delete-history";
  remove.textContent = "Eliminar historial";
  remove.addEventListener("click", () => deleteHistory(entry.id));
  actions.append(remove);
  detail.append(totalsLine, movementRows, actions);
  details.append(summary, detail);
  return details;
}

function createHistoryMetric(label, value) {
  const metric = document.createElement("span");
  metric.append(`${label}: `);
  const amount = document.createElement("strong");
  amount.textContent = value;
  metric.append(amount);
  return metric;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 4200);
}

salaryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const salary = Number(salaryInput.value);
  if (!Number.isFinite(salary) || salary < 0) {
    showToast("Ingresa un salario válido, igual o mayor que cero.");
    salaryInput.focus();
    return;
  }
  if (persistState({ ...appState, salary })) showToast("Salario quincenal guardado.");
});

document.querySelectorAll(".type-option").forEach((button) => {
  button.addEventListener("click", () => {
    const selectedType = button.dataset.type;
    movementTypeInput.value = selectedType;
    document.querySelectorAll(".type-option").forEach((option) => {
      const selected = option === button;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
  });
});

movementForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(movementForm);
  const amount = Number(formData.get("amount"));
  const concept = String(formData.get("concept")).trim();
  const date = String(formData.get("date"));
  const category = String(formData.get("category"));

  if (!concept || !Number.isFinite(amount) || amount <= 0 || !isValidDateString(date) || !CATEGORIES.includes(category)) {
    showToast("Revisa el concepto, el importe, la categoría y la fecha.");
    return;
  }

  const movement = {
    id: createId(),
    type: movementTypeInput.value,
    concept,
    amount,
    category,
    date,
    createdAt: Date.now(),
  };
  if (persistState({ ...appState, movements: [...appState.movements, movement] })) {
    movementForm.reset();
    movementTypeInput.value = "expense";
    document.querySelectorAll(".type-option").forEach((option) => {
      const selected = option.dataset.type === "expense";
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
    movementDateInput.value = getTodayDate();
    showToast(`${movement.type === "income" ? "Ingreso" : "Gasto"} agregado.`);
    document.querySelector("#concept").focus();
  }
});

function getTodayDate() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function removeMovement(id) {
  const movement = appState.movements.find((item) => item.id === id);
  if (!movement) return;
  const nextMovements = appState.movements.filter((item) => item.id !== id);
  if (persistState({ ...appState, movements: nextMovements })) showToast("Movimiento eliminado.");
}

resetButton.addEventListener("click", () => {
  if (appState.movements.length > 0) resetDialog.showModal();
});

document.querySelector("#save-and-reset").addEventListener("click", () => {
  const entry = {
    id: createId(),
    savedAt: new Date().toISOString(),
    salary: appState.salary,
    movements: appState.movements.map((movement) => ({ ...movement })),
  };
  if (persistState({ ...appState, movements: [], history: [...appState.history, entry] })) {
    resetDialog.close();
    showToast("Quincena guardada en el historial y movimientos reiniciados.");
  }
});

document.querySelector("#reset-without-saving").addEventListener("click", () => {
  if (persistState({ ...appState, movements: [] })) {
    resetDialog.close();
    showToast("Movimientos reiniciados sin guardar.");
  }
});

function deleteHistory(id) {
  const entry = appState.history.find((item) => item.id === id);
  if (!entry || !window.confirm("¿Eliminar este historial guardado? Esta acción no se puede deshacer.")) return;
  if (persistState({ ...appState, history: appState.history.filter((item) => item.id !== id) })) {
    showToast("Historial eliminado.");
  }
}

movementDateInput.value = getTodayDate();
render();
