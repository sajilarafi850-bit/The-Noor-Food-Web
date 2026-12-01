// Shared code. Every page loads this file first.

const API_URL = "http://127.0.0.1:8000";

function formatPrice(value) {
  return `Rs ${Number(value).toLocaleString("en-PK")}`;
}

function formatDate(text) {
  const date = new Date(text);
  if (!text || Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function showMessage(text) {
  document.querySelector("#message").textContent = text;
}

async function getJson(path) {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) {
    throw new Error(`The API answered ${response.status}`);
  }
  return response.json();
}

// Sends data to the API (POST, PATCH, DELETE...).
// If the API says no, the error carries the status number in error.status.
async function sendJson(method, path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.json()).detail;
    } catch {
      // the answer had no JSON body
    }
    const error = new Error(`The API answered ${response.status}`);
    error.status = response.status;
    error.detail = typeof detail === "string" ? detail : "";
    throw error;
  }
  // A successful DELETE answers 204 with no body
  if (response.status === 204) {
    return null;
  }
  return response.json();
}

// The API gives at most 100 rows per request.
// This asks again and again until every row has been collected.
async function getAllRows(path) {
  const pageSize = 100;
  const joiner = path.includes("?") ? "&" : "?";
  const rows = [];
  while (true) {
    const page = await getJson(
      `${path}${joiner}limit=${pageSize}&offset=${rows.length}`
    );
    rows.push(...page);
    if (page.length < pageSize) {
      return rows;
    }
  }
}

// Fills a <select> with options. Each item is { value, text }.
function fillSelect(select, items, placeholder) {
  select.replaceChildren();
  if (placeholder) {
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = placeholder;
    select.append(empty);
  }
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.value;
    option.textContent = item.text;
    select.append(option);
  }
}