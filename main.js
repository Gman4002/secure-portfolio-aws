(function () {
  // Email: assembled at runtime so the address isn't sitting in the HTML for scrapers.
  var user = "gfdmail4";
  var domain = "gmail.com";
  var address = user + "@" + domain;
  document.querySelectorAll(".js-email").forEach(function (el) {
    el.setAttribute("href", "mailto:" + address);
    el.setAttribute("title", address);
  });

  // Footer year.
  var year = document.querySelector(".js-year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Theme toggle (remembers the choice when storage is available).
  var root = document.documentElement;
  var toggle = document.querySelector(".theme-toggle");
  function currentTheme() {
    var set = root.getAttribute("data-theme");
    if (set) return set;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  // Gallery lightbox: open images in place and step through each card's gallery.
  var galleries = document.querySelectorAll(".gallery");
  if (galleries.length && typeof HTMLDialogElement === "function") {
    var box = document.createElement("dialog");
    box.className = "lightbox";
    box.setAttribute("aria-label", "Image viewer");
    box.innerHTML =
      '<figure class="lightbox-figure">' +
        '<img class="lightbox-img" alt="">' +
        '<figcaption class="lightbox-caption"></figcaption>' +
      '</figure>' +
      '<p class="lightbox-count" aria-live="polite"></p>' +
      '<button type="button" class="lightbox-btn lightbox-close" aria-label="Close">&times;</button>' +
      '<button type="button" class="lightbox-btn lightbox-prev" aria-label="Previous image">&#8249;</button>' +
      '<button type="button" class="lightbox-btn lightbox-next" aria-label="Next image">&#8250;</button>';
    document.body.appendChild(box);

    var img = box.querySelector(".lightbox-img");
    var caption = box.querySelector(".lightbox-caption");
    var count = box.querySelector(".lightbox-count");
    var prevBtn = box.querySelector(".lightbox-prev");
    var nextBtn = box.querySelector(".lightbox-next");
    var items = [];
    var index = 0;
    var opener = null;

    function show(i) {
      index = (i + items.length) % items.length;
      var link = items[index];
      var thumb = link.querySelector("img");
      img.src = link.getAttribute("href");
      img.alt = thumb ? thumb.alt : "";
      caption.textContent = img.alt;
      count.textContent = (index + 1) + " / " + items.length;
      var single = items.length < 2;
      prevBtn.hidden = single;
      nextBtn.hidden = single;
    }

    galleries.forEach(function (gallery) {
      var links = Array.prototype.slice.call(gallery.querySelectorAll("a"));
      links.forEach(function (link, i) {
        link.addEventListener("click", function (e) {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // keep "open in new tab"
          e.preventDefault();
          items = links;
          opener = link;
          show(i);
          document.body.classList.add("lightbox-open");
          box.showModal();
        });
      });
    });

    prevBtn.addEventListener("click", function () { show(index - 1); });
    nextBtn.addEventListener("click", function () { show(index + 1); });
    box.querySelector(".lightbox-close").addEventListener("click", function () { box.close(); });

    // Click on the backdrop (outside the image and buttons) closes it.
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.classList.contains("lightbox-figure")) box.close();
    });

    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); show(index - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(index + 1); }
    });

    // Swipe left/right on touch screens.
    var startX = null;
    box.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40 && items.length > 1) show(index + (dx < 0 ? 1 : -1));
    });

    box.addEventListener("close", function () {
      img.removeAttribute("src");
      document.body.classList.remove("lightbox-open");
      if (opener) opener.focus();
    });
  }
})();
