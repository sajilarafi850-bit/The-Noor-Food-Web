// Orders page

// Which status an order can move to next.
// The API has the same rules; this only decides what the page offers.
const NEXT_STATUSES = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};
const DELETABLE_STATUSES = ["pending", "cancelled"];

const orderForm = document.querySelector("#order-form");
const itemRows = document.querySelector("#item-rows");
const formMessage = document.querySelector("#form-message");

let productChoices = []; // products that can be ordered right now

function statusText(status) {
  return status.replaceAll("_", " ");
}

// Turns an API error into a sentence for the person using the page
function errorText(error, fallback) {
  if (error.detail) {
    return error.detail;
  }
  if (error.status === 422) {
    return "Some values are not valid. Check the form and try again.";
  }
  return `${fallback} ${error.message}`;
}

function orderCard(order) {
  const card = document.createElement("li");
  card.className = "product-card order-card";

  const title = document.createElement("h3");
  title.textContent = `Order #${order.order_id}`;
  card.append(title);

  if (order.customer_name) {
    const customer = document.createElement("p");
    customer.textContent = order.customer_name;
    card.append(customer);
  }

  if (order.status) {
    const status = document.createElement("p");
    status.className = "stock";
    status.textContent = statusText(order.status);
    card.append(status);
  }

  const date = formatDate(order.ordered_at);
  if (date) {
    const when = document.createElement("p");
    when.textContent = date;
    card.append(when);
  }

  if (order.delivery_fee !== undefined) {
    const fee = document.createElement("p");
    fee.textContent = `Delivery fee: ${formatPrice(order.delivery_fee)}`;
    card.append(fee);
  }

  const nextStatuses = NEXT_STATUSES[order.status] ?? [];
  const canDelete = DELETABLE_STATUSES.includes(order.status);
  if (nextStatuses.length > 0 || canDelete) {
    const actions = document.createElement("div");
    actions.className = "card-actions";

    if (nextStatuses.length > 0) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", `New status for order ${order.order_id}`);
      fillSelect(
        select,
        nextStatuses.map((s) => ({ value: s, text: statusText(s) }))
      );

      const updateButton = document.createElement("button");
      updateButton.type = "button";
      updateButton.textContent = "Update status";
      updateButton.addEventListener("click", () =>
        changeStatus(order, select.value, updateButton)
      );
      actions.append(select, updateButton);
    }

    if (canDelete) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "danger";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () =>
        deleteOrder(order, deleteButton)
      );
      actions.append(deleteButton);
    }

    card.append(actions);
  }

  return card;
}

async function loadOrders() {
  showMessage("Loading orders...");
  try {
    const orders = await getJson("/orders?limit=100");
    const list = document.querySelector("#order-list");
    list.replaceChildren();
    for (const order of orders) {
      list.append(orderCard(order));
    }
    showMessage(`${orders.length} orders`);
  } catch (error) {
    showMessage(`Couldn't load orders. ${error.message}`);
  }
}

// ----- Change the status of an order, or delete it -----

async function changeStatus(order, newStatus, button) {
  if (
    newStatus === "cancelled" &&
    !confirm(`Cancel order #${order.order_id}? Its items go back into stock.`)
  ) {
    return;
  }
  button.disabled = true;
  formMessage.textContent = "Saving...";
  try {
    await sendJson("PATCH", `/orders/${order.order_id}`, { status: newStatus });
    formMessage.textContent =
      `Order #${order.order_id} is now ${statusText(newStatus)}.`;
    await Promise.all([loadOrders(), loadProductChoices()]);
  } catch (error) {
    button.disabled = false;
    formMessage.textContent = errorText(error, "Couldn't update the order.");
    if (error.status === 409 || error.status === 404) {
      await loadOrders(); // the order changed since this page was loaded
    }
  }
}

async function deleteOrder(order, button) {
  if (!confirm(`Delete order #${order.order_id}? This can't be undone.`)) {
    return;
  }
  button.disabled = true;
  formMessage.textContent = "Deleting...";
  try {
    await sendJson("DELETE", `/orders/${order.order_id}`);
    formMessage.textContent = `Order #${order.order_id} was deleted.`;
    await Promise.all([loadOrders(), loadProductChoices()]);
  } catch (error) {
    button.disabled = false;
    formMessage.textContent = errorText(error, "Couldn't delete the order.");
    if (error.status === 409 || error.status === 404) {
      await loadOrders();
    }
  }
}

// ----- Place a new order -----

function fillProductSelect(select) {
  const keep = select.value;
  fillSelect(
    select,
    productChoices.map((p) => ({
      value: p.product_id,
      text: `${p.name} · ${formatPrice(p.unit_price)} · ${p.stock_quantity} left`,
    })),
    "Choose a product"
  );
  select.value = keep; // stays empty if that product is no longer offered
}

// A customer can't order more than what is in stock
function limitQuantity(select, quantityInput) {
  const product = productChoices.find(
    (p) => String(p.product_id) === select.value
  );
  if (product) {
    quantityInput.max = product.stock_quantity;
  } else {
    quantityInput.removeAttribute("max");
  }
}

function updateRemoveButtons() {
  const rows = itemRows.querySelectorAll(".item-row");
  for (const row of rows) {
    row.querySelector(".remove-item").hidden = rows.length === 1;
  }
}

function addItemRow() {
  const row = document.createElement("div");
  row.className = "item-row";

  const select = document.createElement("select");
  select.className = "item-product";
  select.required = true;
  select.setAttribute("aria-label", "Product");
  fillProductSelect(select);

  const quantity = document.createElement("input");
  quantity.className = "item-quantity";
  quantity.type = "number";
  quantity.min = "1";
  quantity.step = "1";
  quantity.value = "1";
  quantity.required = true;
  quantity.setAttribute("aria-label", "Quantity");

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-item";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    row.remove();
    updateRemoveButtons();
  });

  select.addEventListener("change", () => limitQuantity(select, quantity));

  row.append(select, quantity, remove);
  itemRows.append(row);
  updateRemoveButtons();
}

function resetOrderForm() {
  orderForm.reset();
  itemRows.replaceChildren();
  addItemRow();
}

async function loadCustomers() {
  try {
    const customers = await getAllRows("/customers?is_active=true");
    fillSelect(
      document.querySelector("#order-customer"),
      customers.map((c) => ({ value: c.customer_id, text: c.full_name })),
      "Choose a customer"
    );
  } catch (error) {
    formMessage.textContent = `Couldn't load customers. ${error.message}`;
  }
}

async function loadProductChoices() {
  try {
    const products = await getAllRows("/products?in_stock=true");
    productChoices = products.filter((p) => !p.is_discontinued);
    for (const row of itemRows.querySelectorAll(".item-row")) {
      const select = row.querySelector(".item-product");
      fillProductSelect(select);
      limitQuantity(select, row.querySelector(".item-quantity"));
    }
  } catch (error) {
    formMessage.textContent = `Couldn't load products. ${error.message}`;
  }
}

async function placeOrder(event) {
  event.preventDefault();
  const button = document.querySelector("#order-save");

  const items = [...itemRows.querySelectorAll(".item-row")].map((row) => ({
    product_id: Number(row.querySelector(".item-product").value),
    quantity: Number(row.querySelector(".item-quantity").value),
  }));

  const productIds = new Set(items.map((item) => item.product_id));
  if (productIds.size !== items.length) {
    formMessage.textContent = "Each product can only be listed once.";
    return;
  }

  const body = {
    customer_id: Number(document.querySelector("#order-customer").value),
    items,
    delivery_fee: document.querySelector("#order-fee").value || "0",
    discount_code: document.querySelector("#order-code").value.trim() || null,
  };

  button.disabled = true; // stops a double click from placing two orders
  formMessage.textContent = "Placing the order...";
  try {
    const created = await sendJson("POST", "/orders", body);
    resetOrderForm();
    formMessage.textContent = `Order #${created.order_id} was placed.`;
    await Promise.all([loadOrders(), loadProductChoices()]);
  } catch (error) {
    formMessage.textContent = errorText(error, "Couldn't place the order.");
    if (error.status === 409) {
      await loadProductChoices(); // stock may have changed
    }
  } finally {
    button.disabled = false;
  }
}

orderForm.addEventListener("submit", placeOrder);
document.querySelector("#add-item").addEventListener("click", addItemRow);

addItemRow();
loadCustomers();
loadProductChoices();
loadOrders();