const btnSearch = document.getElementById("btnSearch");
const q = document.getElementById("q");
const msg = document.getElementById("msg");
const results = document.getElementById("results");
const filter = document.getElementById("filterType");

btnSearch.addEventListener("click", searchHandler);
q.addEventListener("keypress", (e) => {
  if (e.key === "Enter") searchHandler();
});

// ---------- Search Handler ----------
async function searchHandler() {
  const type = filter.value;
  if (type === "author") await searchAuthor();
  else await searchBook();
}

// ---------- Search Author ----------
async function searchAuthor() {
  const name = q.value.trim();
  if (!name) return alert("Please enter an author name!");
  showSpinner("Searching author...");
  results.innerHTML = "";

  try {
    const data = await window.electronAPI.fetchAuthor(name);
    if (!data || !data.docs || data.docs.length === 0) {
      showNotFound("author", name);
      return;
    }
    msg.textContent = "";
    displayAuthors(data.docs);
  } catch (err) {
    console.error("❌ Error:", err);
    msg.textContent = "Network or API error — please try again later.";
  } finally {
    hideSpinner();
  }
}

// ---------- Search Book ----------
async function searchBook() {
  const title = q.value.trim();
  if (!title) return alert("Please enter a book title!");
  showSpinner("Searching books...");
  results.innerHTML = "";

  try {
    const res = await fetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=20`);
    const data = await res.json();

    if (!data.docs || data.docs.length === 0) {
      showNotFound("book", title);
      return;
    }

    msg.textContent = "";
    await displayBookResults(data.docs);
  } catch (err) {
    console.error("❌ Error:", err);
    msg.textContent = "Error searching books.";
  } finally {
    hideSpinner();
  }
}

// ---------- Display direct book search results ----------
async function displayBookResults(books) {
  results.innerHTML = "";

  for (const [index, book] of books.entries()) {
    const div = document.createElement("div");
    div.className = "card";
    div.style.setProperty("--card-index", index);

    const coverUrl = getBookCover(book);
    const author = book.author_name ? book.author_name.join(", ") : "Unknown";
    const published = book.first_publish_year || "N/A";

    const ebookInfo = await fetchEbookAvailability(book.key);
    const ebookAvailable =
      ebookInfo.status === "Available"
        ? '<span style="color:#22c55e; font-weight:600;">✅ Available</span>'
        : '<span style="color:#ef4444; font-weight:600;">❌ Not Available</span>';

    div.innerHTML = `
      <img src="${coverUrl}" alt="${book.title}" class="book-cover"
           onerror="this.src='assets/nocover.png'">
      <h3>${book.title}</h3>
      <p><strong>Author:</strong> ${author}</p>
      <p><strong>Published:</strong> ${published}</p>
      <p><strong>E-Book:</strong> ${ebookAvailable}</p>
      <div class="book-actions"></div>
    `;

    const actionsDiv = div.querySelector(".book-actions");

    // ➕ Add to My List
    const addBtn = document.createElement("button");
    addBtn.className = "btn";
    addBtn.textContent = "➕ Add to My List";
    addBtn.addEventListener("click", () => {
      const entry = {
        key: book.key,
        title: book.title,
        author: author,
        published: published,
        cover: coverUrl,
        ebook: ebookInfo.status,
        status: "Plan to Read",
        summary: "",
        addedAt: new Date().toISOString(),
      };
      window.electronAPI.addBook(entry);
      alert(`"${book.title}" added to your reading list!`);
    });
    actionsDiv.appendChild(addBtn);

    // 📖 Read Now
    const readBtn = document.createElement("button");
    readBtn.className = "btn-read";
    readBtn.textContent = "📖 Read Now";
    if (ebookInfo.status === "Available") {
      readBtn.addEventListener("click", () => {
        window.electronAPI.openReader(ebookInfo.readUrl);
      });
    } else {
      readBtn.disabled = true;
      readBtn.style.opacity = "0.6";
      readBtn.style.cursor = "not-allowed";
    }
    actionsDiv.appendChild(readBtn);

    results.appendChild(div);
  }
}

// ---------- Not Found Message ----------
function showNotFound(type, term) {
  results.innerHTML = `
    <div class="not-found">
      <div class="emoji">😕</div>
      <h2>No ${type} found for "<span>${term}</span>"</h2>
      <p>Try checking the spelling or searching for something else.</p>
      <button id="retry-btn" class="retry-btn">🔁 Back to Search</button>
    </div>
  `;
  msg.textContent = "";

  document.getElementById("retry-btn").addEventListener("click", () => {
    results.innerHTML = "";
    msg.textContent = "";
    q.value = "";
    q.focus();
  });
}

// ---------- Display Author Cards ----------
function displayAuthors(authors) {
  results.innerHTML = "";
  authors.slice(0, 10).forEach((a, i) => {
    const authorKey = a.key.replace("/authors/", "");
    const authorName = a.name;
    const portrait = `https://covers.openlibrary.org/a/olid/${authorKey}-M.jpg`;

    const div = document.createElement("div");
    div.className = "card";
    div.style.setProperty("--card-index", i);

    const img = new Image();
    img.className = "author-img";
    img.alt = authorName;
    img.src = portrait;
    img.onerror = () => (img.style.display = "none");
    div.appendChild(img);

    div.innerHTML += `
      <h3>${authorName}</h3>
      <p><strong>Top Work:</strong> ${a.top_work || "N/A"}</p>
      <p><strong>Work Count:</strong> ${a.work_count || "N/A"}</p>
      <p><strong>Birth Date:</strong> ${a.birth_date || "Unknown"}</p>
      <p><strong>Top Subjects:</strong> ${
        a.top_subjects ? a.top_subjects.slice(0, 3).join(", ") : "N/A"
      }</p>
      <button class="btn-view">📚 View Books</button>
    `;

    div.querySelector(".btn-view").addEventListener("click", async () => {
      showSpinner(`Loading books for ${authorName}...`);
      results.innerHTML = "";
      try {
        const worksData = await window.electronAPI.fetchWorks(a.name || a.key);
        const books = worksData.entries || [];
        if (!Array.isArray(books) || books.length === 0) {
          showNotFound("books", authorName);
          return;
        }

        msg.textContent = "";
        displayBooks(books, authorName);
      } catch (err) {
        console.error("❌ Failed to fetch books:", err);
        msg.textContent = "Error fetching books.";
      } finally {
        hideSpinner();
      }
    });

    results.appendChild(div);
  });
}

// ---------- Display Books for Specific Author ----------
async function displayBooks(books, authorName) {
  results.innerHTML = "";

  const backBtn = document.createElement("button");
  backBtn.textContent = "⬅ Back to Authors";
  backBtn.className = "btn";
  backBtn.style.marginBottom = "20px";
  backBtn.addEventListener("click", () => {
    msg.textContent = "";
    searchAuthor();
  });
  results.appendChild(backBtn);

  for (const [index, book] of books.slice(0, 15).entries()) {
    const div = document.createElement("div");
    div.className = "card";
    div.style.setProperty("--card-index", index);

    const coverUrl = getBookCover(book);
    const title = book.title || "Unknown Title";
    const published = book.first_publish_year || "N/A";

    const ebookInfo = await fetchEbookAvailability(book.key);
    const ebookAvailable =
      ebookInfo.status === "Available"
        ? '<span style="color:#22c55e; font-weight:600;">✅ Available</span>'
        : '<span style="color:#ef4444; font-weight:600;">❌ Not Available</span>';

    div.innerHTML = `
      <img src="${coverUrl}" alt="${title}" class="book-cover"
          onerror="this.src='assets/nocover.png'">
      <h3>${title}</h3>
      <p><strong>Author:</strong> ${authorName}</p>
      <p><strong>First Published:</strong> ${published}</p>
      <p><strong>E-Book:</strong> ${ebookAvailable}</p>
      <div class="book-actions"></div>
    `;

    const actionsDiv = div.querySelector(".book-actions");

    const addBtn = document.createElement("button");
    addBtn.className = "btn";
    addBtn.textContent = "➕ Add to My List";
    addBtn.addEventListener("click", () => {
      const entry = {
        key: book.key,
        title: book.title,
        author: authorName,
        published: published,
        cover: coverUrl,
        ebook: ebookInfo.status,
        status: "Plan to Read",
        summary: "",
        addedAt: new Date().toISOString(),
      };
      window.electronAPI.addBook(entry);
      alert(`"${book.title}" added to your reading list!`);
    });
    actionsDiv.appendChild(addBtn);

    const readBtn = document.createElement("button");
    readBtn.className = "btn-read";
    readBtn.textContent = "📖 Read Now";
    if (ebookInfo.status === "Available") {
      readBtn.addEventListener("click", () => {
        window.electronAPI.openReader(ebookInfo.readUrl);
      });
    } else {
      readBtn.disabled = true;
      readBtn.style.opacity = "0.6";
      readBtn.style.cursor = "not-allowed";
    }
    actionsDiv.appendChild(readBtn);

    results.appendChild(div);
  }
}

// ---------- eBook Availability Check ----------
async function fetchEbookAvailability(workKey) {
  try {
    const cleanKey = workKey.replace("/works/", "");
    const editionsRes = await fetch(
      `https://openlibrary.org/works/${cleanKey}/editions.json?limit=1`
    );
    const editionsData = await editionsRes.json();

    if (!editionsData.entries || editionsData.entries.length === 0) {
      return { status: "Not Available" };
    }

    const edition = editionsData.entries[0];
    const olid = edition.key.replace("/books/", "");
    const readUrl = `https://openlibrary.org/books/${olid}`;
    return { status: "Available", readUrl: readUrl };
  } catch (err) {
    console.error("Error checking eBook availability:", err);
    return { status: "Not Available" };
  }
}

// ---------- Get Book Cover ----------
function getBookCover(book) {
  if (book.cover_i) {
    return `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`;
  } else if (book.cover_id) {
    return `https://covers.openlibrary.org/b/id/${book.cover_id}-M.jpg`;
  } else if (book.isbn && book.isbn.length > 0) {
    return `https://covers.openlibrary.org/b/isbn/${book.isbn[0]}-M.jpg`;
  } else {
    return "assets/nocover.png";
  }
}

// ---------- Spinner ----------
function showSpinner(text = "Loading...") {
  msg.innerHTML = `<div class="spinner"></div><p>${text}</p>`;
}

function hideSpinner() {
  msg.innerHTML = "";
}
