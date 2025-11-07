const listDiv = document.getElementById("list");

(async function loadList() {
  const books = await window.electronAPI.getBooks();
  if (!books.length) {
    listDiv.innerHTML = "<p>No books added yet.</p>";
    return;
  }
  books.forEach(renderBook);
})();

function renderBook(book) {
  const div = document.createElement("div");
  div.className = "book-item";

  // use saved cover or fallback
  const cover = book.cover && book.cover.startsWith("http")
    ? book.cover
    : "assets/nocover.png";

  div.innerHTML = `
    <div class="book-left">
      <img src="${cover}" alt="${book.title}" class="book-cover"
          onerror="this.src='assets/nocover.png'">
    </div>

    <div class="book-right">
      <h3>${book.title}</h3>
      <p><strong>Author:</strong> ${book.author}</p>
      <p><strong>Published:</strong> ${book.published}</p>
      <p><strong>Editions:</strong> ${book.editions}</p>

      <div class="status-section">
        <strong>Status:</strong>
        <div class="status-circles">
          <div class="circle plan ${book.status === 'Plan to Read' ? 'active' : ''}" title="Plan to Read"></div>
          <div class="circle reading ${book.status === 'Reading' ? 'active' : ''}" title="Reading"></div>
          <div class="circle completed ${book.status === 'Completed' ? 'active' : ''}" title="Completed"></div>
        </div>
        <span class="status-label">${book.status || "Plan to Read"}</span>
      </div>

      <!-- 📖 Page / Chapter Tracker -->
      <div class="progress-section">
        <strong>Reading Progress:</strong>
        <div class="tracker-inputs">
          <input type="number" class="page-now" min="0" placeholder="Current" value="${book.pageNow || ''}">
          <span>/</span>
          <input type="number" class="page-total" min="1" placeholder="Total" value="${book.pageTotal || ''}">
          <select class="progress-type">
            <option ${book.progressType === 'Pages' ? 'selected' : ''}>Pages</option>
            <option ${book.progressType === 'Chapters' ? 'selected' : ''}>Chapters</option>
          </select>
        </div>
        <small class="progress-label">${getProgressLabel(book)}</small>
      </div>

      <div class="stars">
        <strong>Rating:</strong>
        <span class="star" data-value="1">★</span>
        <span class="star" data-value="2">★</span>
        <span class="star" data-value="3">★</span>
        <span class="star" data-value="4">★</span>
        <span class="star" data-value="5">★</span>
      </div>

      <p><strong>Summary:</strong></p>
      <textarea class="summary">${book.summary || ""}</textarea>

      <div class="actions">
        <button class="save">💾 Save</button>
        <button class="del">🗑️ Delete</button>
      </div>
    </div>
  `;

  // --- Star Ratings ---
  const stars = div.querySelectorAll(".star");
  const savedRating = book.rating || 0;
  highlightStars(stars, savedRating);

  stars.forEach((star) => {
    star.addEventListener("click", () => {
      const value = parseInt(star.dataset.value);
      book.rating = value;
      highlightStars(stars, value);
    });
  });

  function highlightStars(stars, rating) {
    stars.forEach((s, i) => s.classList.toggle("active", i < rating));
  }

  // --- Status Circles ---
  const circles = div.querySelectorAll(".circle");
  const label = div.querySelector(".status-label");
  circles.forEach((circle) => {
    circle.addEventListener("click", () => {
      circles.forEach((c) => c.classList.remove("active"));
      circle.classList.add("active");
      const newStatus = circle.title;
      label.textContent = newStatus;
      book.status = newStatus;
    });
  });

  // --- Page / Chapter Tracker ---
  const pageNow = div.querySelector(".page-now");
  const pageTotal = div.querySelector(".page-total");
  const progressType = div.querySelector(".progress-type");
  const progressLabel = div.querySelector(".progress-label");

  function updateProgress() {
    book.pageNow = parseInt(pageNow.value) || 0;
    book.pageTotal = parseInt(pageTotal.value) || 0;
    book.progressType = progressType.value;
    progressLabel.textContent = getProgressLabel(book);
  }

  [pageNow, pageTotal, progressType].forEach((el) =>
    el.addEventListener("input", updateProgress)
  );

  // --- Save Button ---
  div.querySelector(".save").addEventListener("click", async () => {
    book.summary = div.querySelector(".summary").value;
    await window.electronAPI.saveBook(book);
    alert(`Saved changes for "${book.title}"`);
  });

  // --- Delete Button ---
  div.querySelector(".del").addEventListener("click", async () => {
    if (!confirm(`Remove "${book.title}" from your list?`)) return;
    await window.electronAPI.deleteBook(book.key);
    div.remove();
  });

  listDiv.appendChild(div);
}

function getProgressLabel(book) {
  if (!book.pageNow || !book.pageTotal) return "Progress not set.";
  const percent = Math.min(
    100,
    Math.round((book.pageNow / book.pageTotal) * 100)
  );
  return `${book.pageNow} of ${book.pageTotal} ${book.progressType || "Pages"} (${percent}%)`;
}
