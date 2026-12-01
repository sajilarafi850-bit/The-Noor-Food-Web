// Categories page

function categoryCard(category) {
  const card = document.createElement("li");
  card.className = "product-card category-card";

  const link = document.createElement("a");
  link.href = `products.html?category_id=${category.category_id}`;

  const name = document.createElement("h3");
  name.textContent = category.name;

  const hint = document.createElement("p");
  hint.textContent = "View products";

  link.append(name, hint);
  card.append(link);
  return card;
}

async function loadCategories() {
  showMessage("Loading categories...");
  try {
    const categories = await getJson("/categories");
    const list = document.querySelector("#category-list");
    list.replaceChildren();
    for (const category of categories) {
      list.append(categoryCard(category));
    }
    showMessage(`${categories.length} categories`);
  } catch (error) {
    showMessage(`Couldn't load categories. ${error.message}`);
  }
}

async function addCategory(event) {
  event.preventDefault();
  const input = document.querySelector("#category-name");
  const button = event.currentTarget.querySelector("button");
  const note = document.querySelector("#form-message");

  const name = input.value.trim();
  if (name.length < 2) {
    note.textContent = "Type at least 2 letters.";
    return;
  }

  button.disabled = true; // stops a double click from saving twice
  note.textContent = "Saving...";
  try {
    const created = await sendJson("POST", "/categories", { name });
    input.value = "";
    note.textContent = `Added "${created.name}".`;
    await loadCategories();
  } catch (error) {
    if (error.status === 409) {
      note.textContent = error.detail || "That category already exists.";
    } else if (error.status === 422) {
      note.textContent = "That name is not valid.";
    } else {
      note.textContent = `Couldn't add the category. ${error.message}`;
    }
  } finally {
    button.disabled = false;
  }
}

document.querySelector("#category-form").addEventListener("submit", addCategory);

loadCategories();