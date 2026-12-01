// Products page
// The category comes from the address, for example products.html?category_id=3

const PRODUCT_LIMIT = 100;

const params = new URLSearchParams(window.location.search);
const rawCategory = params.get("category_id") ?? "";
const selectedCategoryId = /^\d+$/.test(rawCategory) ? Number(rawCategory) : null;

function stockLabel(product) {
  if (product.is_discontinued) {
    return "No longer sold";
  } else if (product.stock_quantity === 0) {
    return "Out of stock";
  } else if (product.stock_quantity < 50) {
    return `Only ${product.stock_quantity} left`;
  } else {
    return "In stock";
  }
}

function productImage(product) {
  const box = document.createElement("div");
  box.className = "product-image";

  function showPlaceholder() {
    box.classList.add("no-image");
    box.replaceChildren("No image");
  }

  const url = product.image_url;
  if (!url) {
    showPlaceholder();
    return box;
  }

  const img = document.createElement("img");
  // Paths like "/images/1.jpg" point to the images folder next to this page.
  // We remove the first "/" so the browser looks beside products.html.
  // Full links like "https://..." are used as they are.
  img.src = url.startsWith("/") ? url.slice(1) : url;
  img.alt = product.name;
  img.loading = "lazy";
  img.addEventListener("error", showPlaceholder);
  box.append(img);
  return box;
}

function productCard(product) {
  const card = document.createElement("li");
  card.className = "product-card";

  const name = document.createElement("h3");
  name.textContent = product.name;

  const price = document.createElement("p");
  price.className = "price";
  price.textContent = formatPrice(product.unit_price);

  const isLow = product.is_discontinued || product.stock_quantity < 50;
  const stock = document.createElement("p");
  stock.className = isLow ? "stock low" : "stock";
  stock.textContent = stockLabel(product);

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Edit";
  editButton.addEventListener("click", () => startEdit(product));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "danger";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () =>
    deleteProduct(product, deleteButton)
  );

  actions.append(editButton, deleteButton);
  card.append(productImage(product), name, price, stock, actions);
  return card;
}

function showProducts(products) {
  const list = document.querySelector("#product-list");
  list.replaceChildren();
  for (const product of products) {
    list.append(productCard(product));
  }
}

function filterLink(text, href, isActive) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  if (isActive) {
    link.className = "active";
    link.setAttribute("aria-current", "true");
  }
  item.append(link);
  return item;
}

function showCategoryFilter(categories) {
  const list = document.querySelector("#category-filter");
  list.replaceChildren();
  list.append(filterLink("All", "products.html", selectedCategoryId === null));

  for (const category of categories) {
    const isActive = category.category_id === selectedCategoryId;
    list.append(
      filterLink(
        category.name,
        `products.html?category_id=${category.category_id}`,
        isActive
      )
    );
    if (isActive) {
      document.querySelector("#page-title").textContent = `Products: ${category.name}`;
    }
  }
}

async function loadCategoryFilter() {
  try {
    const categories = await getJson("/categories");
    showCategoryFilter(categories);
    fillSelect(
      document.querySelector("#product-category"),
      categories.map((c) => ({ value: c.category_id, text: c.name })),
      "Choose a category"
    );
  } catch (error) {
    // The product list still works without the filter buttons
    console.error("Couldn't load categories", error);
  }
}

async function loadProducts() {
  showMessage("Loading products...");
  try {
    let path = `/products?limit=${PRODUCT_LIMIT}`;
    if (selectedCategoryId !== null) {
      path += `&category_id=${selectedCategoryId}`;
    }
    const products = await getJson(path);
    showProducts(products);

    if (products.length === 0) {
      showMessage("No products found.");
    } else if (products.length === PRODUCT_LIMIT) {
      showMessage(`Showing the first ${PRODUCT_LIMIT} products.`);
    } else {
      showMessage(`${products.length} products`);
    }
  } catch (error) {
    showMessage(`Couldn't load products. ${error.message}`);
  }
}

// ----- Add, edit and delete products -----

const productForm = document.querySelector("#product-form");
const formMessage = document.querySelector("#form-message");
let editingProduct = null; // the product being edited, or null when adding

function field(id) {
  return document.querySelector(`#${id}`);
}

function resetForm() {
  editingProduct = null;
  productForm.reset();
  field("product-sku").disabled = false;
  field("discontinued-label").hidden = true;
  field("product-cancel").hidden = true;
  field("product-save").textContent = "Add product";
  field("form-title").textContent = "Add a product";
}

function startEdit(product) {
  resetForm();
  editingProduct = product;
  field("form-title").textContent = `Edit: ${product.name}`;
  field("product-name").value = product.name;
  field("product-sku").value = product.sku;
  field("product-sku").disabled = true; // the SKU can't be changed
  field("product-category").value = product.category_id;
  field("product-supplier").value = product.supplier_id;
  field("product-price").value = product.unit_price;
  field("product-stock").value = product.stock_quantity;
  field("product-image").value = product.image_url ?? "";
  field("product-discontinued").checked = product.is_discontinued;
  field("discontinued-label").hidden = false;
  field("product-cancel").hidden = false;
  field("product-save").textContent = "Save changes";
  formMessage.textContent = "";
  productForm.scrollIntoView({ behavior: "smooth" });
}

async function saveProduct(event) {
  event.preventDefault();
  const button = field("product-save");

  const name = field("product-name").value.trim();
  if (name.length < 2) {
    formMessage.textContent = "The name needs at least 2 letters.";
    return;
  }

  const body = {
    name,
    category_id: Number(field("product-category").value),
    supplier_id: Number(field("product-supplier").value),
    unit_price: field("product-price").value,
    stock_quantity: Number(field("product-stock").value),
    image_url: field("product-image").value.trim() || null,
  };

  button.disabled = true; // stops a double click from saving twice
  formMessage.textContent = "Saving...";
  try {
    let saved;
    if (editingProduct) {
      body.is_discontinued = field("product-discontinued").checked;
      saved = await sendJson(
        "PATCH",
        `/products/${editingProduct.product_id}`,
        body
      );
    } else {
      body.sku = field("product-sku").value.trim();
      saved = await sendJson("POST", "/products", body);
    }
    resetForm();
    formMessage.textContent = `Saved "${saved.name}".`;
    await loadProducts();
  } catch (error) {
    if (error.status === 409) {
      formMessage.textContent =
        "That SKU is already used, or the category or supplier doesn't exist.";
    } else if (error.status === 422) {
      formMessage.textContent =
        "Some values are not valid. Check the price, stock and SKU.";
    } else if (error.status === 404) {
      formMessage.textContent = "This product no longer exists.";
      resetForm();
      await loadProducts();
    } else {
      formMessage.textContent = `Couldn't save the product. ${error.message}`;
    }
  } finally {
    button.disabled = false;
  }
}

async function deleteProduct(product, button) {
  if (!confirm(`Delete "${product.name}"? This can't be undone.`)) {
    return;
  }
  button.disabled = true;
  try {
    await sendJson("DELETE", `/products/${product.product_id}`);
    if (editingProduct && editingProduct.product_id === product.product_id) {
      resetForm();
    }
    formMessage.textContent = `Deleted "${product.name}".`;
    await loadProducts();
  } catch (error) {
    button.disabled = false;
    if (error.status === 409) {
      formMessage.textContent =
        `"${product.name}" is part of an order, so it can't be deleted. ` +
        "Edit it and tick 'No longer sold' instead.";
    } else if (error.status === 404) {
      formMessage.textContent = "This product was already deleted.";
      await loadProducts();
    } else {
      formMessage.textContent = `Couldn't delete the product. ${error.message}`;
    }
  }
}

async function loadSuppliers() {
  try {
    const suppliers = await getAllRows("/suppliers");
    fillSelect(
      field("product-supplier"),
      suppliers.map((s) => ({ value: s.supplier_id, text: s.name })),
      "Choose a supplier"
    );
  } catch (error) {
    formMessage.textContent = `Couldn't load suppliers. ${error.message}`;
  }
}

productForm.addEventListener("submit", saveProduct);
field("product-cancel").addEventListener("click", () => {
  resetForm();
  formMessage.textContent = "";
});

loadCategoryFilter();
loadSuppliers();
loadProducts();