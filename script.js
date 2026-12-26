/* =========================================================
   Shorouk — Storefront interactions
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const STORAGE_CART = "shorouk_cart";
  const STORAGE_WISH = "shorouk_wishlist";
  const FREE_SHIPPING = 150;

  const escapeHTML = (str) => String(str).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  const readJSON = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const saveJSON = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  };

  // Build catalog from product cards
  const catalog = {};
  $$(".product-card").forEach(card => {
    catalog[card.dataset.id] = {
      id: card.dataset.id,
      name: card.dataset.name,
      price: Number(card.dataset.price),
      category: card.dataset.category,
      sub: $(".product-sub", card)?.textContent || "",
      image: $("img", card)?.getAttribute("src") || "",
      card
    };
  });

  let cart = readJSON(STORAGE_CART, {});
  let wishlist = readJSON(STORAGE_WISH, []);
  if (typeof cart !== "object" || cart === null || Array.isArray(cart)) cart = {};
  if (!Array.isArray(wishlist)) wishlist = [];
  // Drop stale ids
  cart = Object.fromEntries(Object.entries(cart).filter(([id, qty]) => catalog[id] && Number(qty) > 0));
  wishlist = wishlist.filter(id => catalog[id]);

  const toastEl = $("#toast");
  let toastTimer;
  const toast = (message) => {
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 2600);
  };

  /* ---------- Motion preferences ---------- */
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const desktopWide = window.matchMedia("(min-width: 861px)");
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ---------- Entry sequence ---------- */
  const preloader = $("#preloader");
  const preloaderBar = $("#preloaderBar");
  const preloadStart = performance.now();
  let preloaderDone = false;

  function finishPreload() {
    if (preloaderDone) return;
    preloaderDone = true;
    const wait = reduceMotion.matches ? 0 : Math.max(0, 420 - (performance.now() - preloadStart));
    setTimeout(() => {
      if (preloaderBar) preloaderBar.style.transform = "scaleX(1)";
      document.body.classList.add("is-loaded");
      preloader?.classList.add("is-done");
      setTimeout(() => preloader?.remove(), reduceMotion.matches ? 50 : 1100);
    }, wait);
  }

  if (preloader) {
    preloaderBar.style.transform = "scaleX(0.15)";
    const heroImg = $(".hero-media img");
    const imgReady = heroImg?.complete
      ? Promise.resolve()
      : new Promise(resolve => {
          if (!heroImg) return resolve();
          heroImg.addEventListener("load", resolve, { once: true });
          heroImg.addEventListener("error", resolve, { once: true });
        });
    Promise.all([document.fonts ? document.fonts.ready : Promise.resolve(), imgReady])
      .then(finishPreload);
    setTimeout(() => { if (!preloaderDone) preloaderBar.style.transform = "scaleX(0.85)"; }, 320);
    setTimeout(finishPreload, 1800);
  } else {
    document.body.classList.add("is-loaded");
  }

  /* ---------- Scroll-driven motion (single rAF loop) ---------- */
  const header = $("#siteHeader");
  const progressEl = $("#scrollProgress");
  const rail = $("#lookbook");
  const railTrack = $("#railTrack");
  const railMeter = $("#railProgress");
  const parallaxEls = $$("[data-parallax]");
  parallaxEls.forEach(el => el.classList.add("is-active"));

  let lastY = window.scrollY;
  let ticking = false;

  function updateMotion() {
    ticking = false;
    const y = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progressEl.style.transform = `scaleX(${clamp(y / maxScroll, 0, 1)})`;

    const hideHeader = !reduceMotion.matches && y > 260 && y > lastY + 4
      && !document.body.classList.contains("no-scroll");
    header.classList.toggle("is-hidden", hideHeader);
    header.classList.toggle("is-scrolled", y > 10);
    lastY = y;

    if (reduceMotion.matches) return;

    // Parallax mapping — composited transforms only
    for (const el of parallaxEls) {
      const rect = el.parentElement.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > window.innerHeight + 120) continue;
      const offset = (rect.top + rect.height / 2 - window.innerHeight / 2) * Number(el.dataset.parallax);
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }

    // Horizontal lookbook journey
    if (rail && railTrack && desktopWide.matches) {
      const rect = rail.getBoundingClientRect();
      const travel = Math.max(1, rail.offsetHeight - window.innerHeight);
      const p = clamp(-rect.top / travel, 0, 1);
      const maxX = Math.max(0, railTrack.scrollWidth - window.innerWidth);
      railTrack.style.transform = `translate3d(${(-p * maxX).toFixed(1)}px, 0, 0)`;
      railMeter.style.transform = `scaleX(${p})`;
    } else if (railTrack && railMeter) {
      railTrack.style.transform = "";
      railMeter.style.transform = "scaleX(0)";
    }
  }
  const requestMotion = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(updateMotion); }
  };
  window.addEventListener("scroll", requestMotion, { passive: true });
  window.addEventListener("resize", requestMotion, { passive: true });
  updateMotion();

  /* ---------- Magnetic components & custom cursor ---------- */
  if (finePointer.matches && !reduceMotion.matches) {
    const cursor = $("#cursor");
    const ring = $(".cursor-ring", cursor);
    const dot = $(".cursor-dot", cursor);
    cursor.classList.add("is-active");

    let mx = -100, my = -100, rx = -100, ry = -100, followRAF = null;
    const follow = () => {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      ring.style.transform = `translate3d(calc(${rx.toFixed(1)}px - 50%), calc(${ry.toFixed(1)}px - 50%), 0)`;
      followRAF = (Math.abs(mx - rx) > 0.2 || Math.abs(my - ry) > 0.2)
        ? requestAnimationFrame(follow) : null;
    };
    window.addEventListener("pointermove", (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate3d(calc(${mx}px - 50%), calc(${my}px - 50%), 0)`;
      cursor.style.opacity = "1";
      cursor.classList.toggle("is-hovering", Boolean(e.target.closest("a, button, .swatch, [role='button']")));
      if (!followRAF) followRAF = requestAnimationFrame(follow);
    }, { passive: true });
    document.addEventListener("pointerleave", () => { cursor.style.opacity = "0"; });

    $$("[data-magnetic]").forEach(el => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.18;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.24;
        el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });
  }

  /* ---------- Scroll reveal ---------- */
  const revealEls = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -30px 0px" });
    revealEls.forEach(el => observer.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add("is-visible"));
  }

  /* ---------- Cart ---------- */
  const cartCountEl = $("#cartCount");
  const cartTitleCountEl = $("#cartTitleCount");
  const cartItemsEl = $("#cartItems");
  const cartFooterEl = $("#cartFooter");
  const cartSubtotalEl = $("#cartSubtotal");
  const shippingTextEl = $("#shippingText");
  const progressFillEl = $("#progressFill");

  const cartTotalItems = () => Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const cartSubtotal = () => Object.entries(cart).reduce((sum, [id, qty]) => sum + (catalog[id]?.price || 0) * qty, 0);

  function renderCart() {
    const items = Object.entries(cart).filter(([id]) => catalog[id]);
    const count = cartTotalItems();
    const subtotal = cartSubtotal();

    cartCountEl.textContent = count;
    cartTitleCountEl.textContent = `(${count})`;

    if (!items.length) {
      cartItemsEl.innerHTML = `
        <div class="cart-empty">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
          <h3>Your bag is empty</h3>
          <p>Good things take time. Explore the pieces made for slow mornings.</p>
          <a href="#new-arrivals" class="btn btn-text" id="emptyShopLink">Shop New Arrivals</a>
        </div>`;
      cartFooterEl.hidden = true;
      $("#emptyShopLink")?.addEventListener("click", closeCart);
    } else {
      cartItemsEl.innerHTML = items.map(([id, qty]) => {
        const p = catalog[id];
        return `<div class="cart-item">
          <img src="${p.image}" alt="${p.name}" />
          <div class="cart-item-details">
            <h3>${p.name}</h3>
            <span>${p.sub}</span>
            <div class="qty-control">
              <button type="button" data-qty="-1" data-id="${id}" aria-label="Decrease quantity of ${p.name}">−</button>
              <span>${qty}</span>
              <button type="button" data-qty="1" data-id="${id}" aria-label="Increase quantity of ${p.name}">+</button>
            </div>
          </div>
          <div class="cart-item-right">
            <strong>$${(p.price * qty).toFixed(0)}</strong>
            <button type="button" class="remove-item" data-remove="${id}">Remove</button>
          </div>
        </div>`;
      }).join("");
      cartFooterEl.hidden = false;
      cartSubtotalEl.textContent = `$${subtotal.toFixed(0)}`;
    }

    const remaining = Math.max(0, FREE_SHIPPING - subtotal);
    shippingTextEl.textContent = remaining === 0
      ? "You've unlocked complimentary shipping ✦"
      : `Add $${remaining.toFixed(0)} more for complimentary shipping`;
    progressFillEl.style.transform = `scaleX(${Math.min(1, subtotal / FREE_SHIPPING)})`;
    saveJSON(STORAGE_CART, cart);
  }

  function addToCart(id) {
    if (!catalog[id]) return;
    cart[id] = (cart[id] || 0) + 1;
    renderCart();
    toast(`${catalog[id].name} added to your bag`);
  }

  cartItemsEl.addEventListener("click", (e) => {
    const qtyBtn = e.target.closest("[data-qty]");
    if (qtyBtn) {
      const { id, qty } = qtyBtn.dataset;
      cart[id] = (cart[id] || 0) + Number(qty);
      if (cart[id] <= 0) delete cart[id];
      renderCart();
      return;
    }
    const removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
      const { remove } = removeBtn.dataset;
      delete cart[remove];
      renderCart();
      toast("Removed from your bag");
    }
  });

  $$("[data-add]").forEach(btn => btn.addEventListener("click", () => addToCart(btn.dataset.add)));

  $("#checkoutBtn").addEventListener("click", () => {
    toast("Demo storefront — checkout is not connected yet");
  });

  /* ---------- Wishlist ---------- */
  const wishlistCountEl = $("#wishlistCount");
  function renderWishlist() {
    wishlistCountEl.textContent = wishlist.length;
    wishlistCountEl.hidden = wishlist.length === 0;
    $$(".wish-btn").forEach(btn => {
      const id = btn.closest(".product-card")?.dataset.id;
      const active = wishlist.includes(id);
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    saveJSON(STORAGE_WISH, wishlist);
  }
  $$(".wish-btn").forEach(btn => btn.addEventListener("click", () => {
    const id = btn.closest(".product-card")?.dataset.id;
    if (!id) return;
    if (wishlist.includes(id)) {
      wishlist = wishlist.filter(x => x !== id);
      toast("Removed from wishlist");
    } else {
      wishlist.push(id);
      toast("Saved to wishlist");
    }
    renderWishlist();
  }));
  $("#wishlistToggle").addEventListener("click", () => {
    toast(wishlist.length ? `${wishlist.length} saved piece${wishlist.length > 1 ? "s" : ""} in your wishlist` : "Your wishlist is empty");
  });

  /* ---------- Drawers ---------- */
  const navDrawer = $("#navDrawer");
  const navBackdrop = $("#navBackdrop");
  const cartDrawer = $("#cartDrawer");
  const cartBackdrop = $("#cartBackdrop");

  const setDrawer = (drawer, backdrop, open) => {
    if (open) header.classList.remove("is-hidden");
    drawer.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    backdrop.hidden = false;
    requestAnimationFrame(() => backdrop.classList.toggle("is-open", open));
    if (!open) setTimeout(() => { if (!drawer.classList.contains("is-open")) backdrop.hidden = true; }, 300);
    document.body.classList.toggle("no-scroll", open || !$("#searchOverlay").hidden);
  };
  const closeNav = () => setDrawer(navDrawer, navBackdrop, false);
  const closeCart = () => setDrawer(cartDrawer, cartBackdrop, false);

  $("#menuToggle").addEventListener("click", () => setDrawer(navDrawer, navBackdrop, true));
  $("#navClose").addEventListener("click", closeNav);
  navBackdrop.addEventListener("click", closeNav);
  $$(".nav-drawer-links a").forEach(a => a.addEventListener("click", closeNav));

  $("#cartToggle").addEventListener("click", () => setDrawer(cartDrawer, cartBackdrop, true));
  $("#cartClose").addEventListener("click", closeCart);
  cartBackdrop.addEventListener("click", closeCart);

  /* ---------- Product filters ---------- */
  const tabs = $$(".filter-tab");
  const productCards = $$(".product-card");
  const emptyState = $("#emptyState");

  function applyFilter(filter) {
    tabs.forEach(tab => {
      const active = tab.dataset.filter === filter;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    let visible = 0;
    productCards.forEach(card => {
      const match = filter === "all" || card.dataset.category === filter;
      card.classList.toggle("is-hidden", !match);
      if (match) {
        visible++;
        card.classList.add("is-visible");
      }
    });
    emptyState.hidden = visible > 0;
  }
  tabs.forEach(tab => tab.addEventListener("click", () => applyFilter(tab.dataset.filter)));
  $$(".collection-card[data-filter], .mega-card[data-filter]").forEach(link => {
    link.addEventListener("click", () => applyFilter(link.dataset.filter));
  });

  // Color swatch selection
  $$(".swatches").forEach(group => {
    group.addEventListener("click", (e) => {
      const swatch = e.target.closest(".swatch");
      if (!swatch) return;
      $$(".swatch", group).forEach(s => s.classList.remove("is-selected"));
      swatch.classList.add("is-selected");
    });
  });

  /* ---------- Search ---------- */
  const searchOverlay = $("#searchOverlay");
  const searchInput = $("#searchInput");
  const searchResults = $("#searchResults");

  const closeSearch = () => {
    searchOverlay.hidden = true;
    document.body.classList.remove("no-scroll");
    searchInput.value = "";
  };
  const openSearch = () => {
    searchOverlay.hidden = false;
    document.body.classList.add("no-scroll");
    renderSearch("");
    setTimeout(() => searchInput.focus(), 40);
  };
  function renderSearch(query) {
    const q = query.trim().toLowerCase();
    const matches = Object.values(catalog).filter(p =>
      !q || `${p.name} ${p.sub} ${p.category}`.toLowerCase().includes(q)
    );
    if (!matches.length) {
      searchResults.innerHTML = `<p class="search-empty">No pieces found for “${escapeHTML(query)}”. Try “linen”, “dress”, or “tote”.</p>`;
      return;
    }
    searchResults.innerHTML = matches.map(p => `
      <div class="search-result" data-result="${p.id}" role="button" tabindex="0">
        <img src="${p.image}" alt="" />
        <div><strong>${p.name}</strong><span>${p.category}</span></div>
        <em>$${p.price}</em>
      </div>`).join("");
  }
  const goToResult = (id) => {
    closeSearch();
    applyFilter("all");
    const card = catalog[id]?.card;
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.animate(
        [{ boxShadow: "0 0 0 3px var(--accent)" }, { boxShadow: "0 0 0 0 transparent" }],
        { duration: 1400, easing: "ease-out" }
      );
    }
  };
  searchResults.addEventListener("click", (e) => {
    const row = e.target.closest("[data-result]");
    if (row) goToResult(row.dataset.result);
  });
  searchResults.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const row = e.target.closest("[data-result]");
      if (row) goToResult(row.dataset.result);
    }
  });
  searchInput.addEventListener("input", () => renderSearch(searchInput.value));
  $("#searchToggle").addEventListener("click", openSearch);
  $("#searchClose").addEventListener("click", closeSearch);
  searchOverlay.addEventListener("click", (e) => { if (e.target === searchOverlay) closeSearch(); });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeNav(); closeCart();
      if (!searchOverlay.hidden) closeSearch();
    }
  });

  /* ---------- Newsletter ---------- */
  const form = $("#newsletterForm");
  const note = $("#newsletterNote");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#newsletterEmail");
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      note.textContent = "Please enter a valid email address.";
      note.className = "form-note is-error";
      input.focus();
      return;
    }
    note.textContent = "Welcome to the Morning List — your 10% code is SUNRISE10.";
    note.className = "form-note is-success";
    input.value = "";
    toast("You're on the list ✦");
  });

  /* ---------- Init ---------- */
  renderCart();
  renderWishlist();
})();
