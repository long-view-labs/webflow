// ============================================================================
// GLOBAL FOOTER LOGIC (served from GitHub via jsDelivr, loaded with defer)
// ----------------------------------------------------------------------------
// This file holds everything that used to be inline in the Webflow site-wide
// footer custom code. The Webflow paste is now a small loader stub (see
// global-footer.html) containing only what must run at parse time: apex
// detection, the Statsig owner flags, the RudderStack stub (eager — see the
// data-team note there), the LinkedIn noscript pixel, and the versioned
// <script defer> tag that loads this file.
//
// Changes here ship by tagging a release and bumping the version in the
// stub's script URL (same flow as global.js).
// ============================================================================

// ============================================================================
// DEFERRED-EXECUTION HELPER
// Runs marketing pixel loaders on the visitor's first interaction (scroll,
// touch, mouse, key) or 10s after the load event, whichever comes first.
// NOT used for RudderStack — that must load eagerly for page-view parity.
// ============================================================================
(function () {
  var callbacks = [];
  var fired = false;
  var events = ["scroll", "mousemove", "touchstart", "keydown", "click"];

  function fire() {
    if (fired) return;
    fired = true;
    events.forEach(function (evt) {
      window.removeEventListener(evt, fire);
    });
    callbacks.forEach(function (fn) {
      try {
        fn();
      } catch (error) {
        console.error("[deferred script] failed", error);
      }
    });
    callbacks = [];
  }

  events.forEach(function (evt) {
    window.addEventListener(evt, fire, { once: true, passive: true });
  });

  function armFallback() {
    setTimeout(fire, 10000);
  }
  if (document.readyState === "complete") {
    armFallback();
  } else {
    window.addEventListener("load", armFallback, { once: true });
  }

  window.__nourishRunDeferred = function (fn) {
    if (fired) {
      fn();
    } else {
      callbacks.push(fn);
    }
  };

  // Back-compat alias for any straggling callers.
  window.__nourishRunWhenIdle = window.__nourishRunDeferred;
})();

// ============================================================================
// HERO-FILTER-SEARCH CONDITIONAL LOADER
// Powers the insurance search widget. Only fetch its 125KB payload on pages
// that actually render the widget.
// ============================================================================
(function () {
  function loadFilterSearch() {
    var widget = document.querySelector(
      ".home-filter_component, .provider-filter_component, .provider-filter_wrapper, .provider-filter_input-group, .provider-filter",
    );
    if (!widget) return;

    var script = document.createElement("script");
    script.src =
      "https://cdn.jsdelivr.net/gh/long-view-labs/webflow@v2.623.7/hero-filter-search.js";
    script.async = true;
    document.body.appendChild(script);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadFilterSearch, {
      once: true,
    });
  } else {
    loadFilterSearch();
  }
})();

// ============================================================================
// TRUSTPILOT BOOTSTRAP
// Only fetch it when an official Trustpilot widget is on the page, on the
// first interaction (10s fallback) or when a widget nears the viewport.
// ============================================================================
(function () {
  var TP_SRC =
    "https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js";
  var loaded = false;

  function loadTrustpilot() {
    if (loaded) return;
    loaded = true;
    var script = document.createElement("script");
    script.src = TP_SRC;
    script.async = true;
    document.body.appendChild(script);
    // The bootstrap draws the widgets it finds as it runs. Init only the ones it left without an
    // iframe: re-initing a drawn widget swaps its iframe and cancels the first load (seen on the
    // /landing ad pages, Oct 30 2026).
    script.onload = function () {
      if (window.Trustpilot) {
        document.querySelectorAll(".trustpilot-widget").forEach(function (el) {
          if (!el.querySelector("iframe")) window.Trustpilot.loadFromElement(el, true);
        });
      }
    };
  }

  function watchWidgets() {
    var widgets = document.querySelectorAll(".trustpilot-widget");
    if (!widgets.length) return;

    // Start on the visitor's first interaction (or 10s after load) so the widgets are drawn
    // before the visitor scrolls to them. Nothing loads before then, so Lighthouse is unchanged.
    // The viewport watcher below stays for widgets that are near the screen on arrival.
    window.__nourishRunDeferred(loadTrustpilot);

    if (!("IntersectionObserver" in window)) {
      loadTrustpilot();
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        if (
          entries.some(function (entry) {
            return entry.isIntersecting;
          })
        ) {
          observer.disconnect();
          loadTrustpilot();
        }
      },
      { rootMargin: "600px" },
    );
    widgets.forEach(function (el) {
      observer.observe(el);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchWidgets, {
      once: true,
    });
  } else {
    watchWidgets();
  }
})();

// ============================================================================
// PROVIDER DIRECTORY IFRAMES (iframe.lazyload with data-src)
// The /conditions, /local-dietitians, /insurance-dietitians and /partners
// templates each carry an inline loader in their Webflow page code that copies
// data-src into src only when the iframe scrolls into view, so the directory
// visibly loads late. Load it on the visitor's first interaction instead (10s
// fallback). The inline loader still fires on view and assigns the same URL;
// that assignment is ignored so the directory does not reload.
// ============================================================================
(function () {
  var SRC = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src");
  if (!SRC || !SRC.set || !SRC.get) return;

  function sameUrl(a, b) {
    try {
      return new URL(a, location.href).href === new URL(b, location.href).href;
    } catch (_) {
      return a === b;
    }
  }

  // Same UTM merge the inline loader does, limited to Nourish's signup host
  // (the rule global.js uses for signup iframes).
  function withUtms(raw) {
    try {
      var url = new URL(raw, location.href);
      if (url.hostname !== "signup." + (window.__nourish_apex || "nourish.com")) return raw;
      if (typeof window.NOURISH_GET_UTMS !== "function") return raw;
      var utms = window.NOURISH_GET_UTMS() || {};
      var changed = false;
      Object.keys(utms).forEach(function (k) {
        if (utms[k] && !url.searchParams.has(k)) {
          url.searchParams.set(k, utms[k]);
          changed = true;
        }
      });
      return changed ? url.toString() : raw;
    } catch (_) {
      return raw;
    }
  }

  function loadIframe(iframe) {
    var current = iframe.getAttribute("src");
    if (current && current !== "about:blank") return;
    var target = withUtms(iframe.getAttribute("data-src"));
    if (!target) return;
    iframe.setAttribute("data-src", target);
    SRC.set.call(iframe, target);
    Object.defineProperty(iframe, "src", {
      configurable: true,
      get: function () {
        return SRC.get.call(this);
      },
      set: function (value) {
        if (!sameUrl(value, SRC.get.call(this))) SRC.set.call(this, value);
      },
    });
  }

  function loadAll() {
    document.querySelectorAll("iframe.lazyload[data-src]").forEach(loadIframe);
  }

  // Wait until the inline loaders (DOMContentLoaded listeners) are attached, so
  // they watch these same iframes rather than ones loaded behind their back.
  window.__nourishRunDeferred(function () {
    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        function () {
          setTimeout(loadAll, 0);
        },
        { once: true },
      );
    } else {
      setTimeout(loadAll, 0);
    }
  });
})();

// ============================================================================
// MOBILE NAV DRAWER
// ============================================================================
(function () {
  function isRendered(el) {
    if (!el || !el.isConnected) return false;
    var node = el;
    while (node && node.nodeType === 1) {
      var style = window.getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden")
        return false;
      node = node.parentElement;
    }
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function setupMobileDrawer(nav) {
    if (!nav || nav === document || nav.dataset.mobileDrawerInit) return;

    // The Webflow wordmark is a decorative SVG, including on CTA-only navs.
    var brand = nav.querySelector(".nav_logo-wrap a.logo.w-nav-brand[href]");
    if (
      brand &&
      (brand.getAttribute("href") === "/" ||
        (brand.origin === window.location.origin && brand.pathname === "/")) &&
      !brand.matches("[aria-label], [aria-labelledby], [title]") &&
      !brand.textContent.trim() &&
      !brand.querySelector("img[alt]") &&
      brand.querySelector('.logo-embed svg[aria-hidden="true"]')
    ) {
      brand.setAttribute("aria-label", "Nourish home");
    }

    var toggle = nav.querySelector(".toggle-menu-2");
    var drawer = nav.querySelector(".nav_mobile-menu");
    var startedBtn = nav.querySelector("#mobile-nav-getstarted");
    if (!toggle || !drawer) return;

    nav.dataset.mobileDrawerInit = "true";

    // Webflow renders the menu toggle as a div. Keep the original element and
    // its interactions, and pair it with this nav's drawer (variants may coexist).
    var id = 1;
    if (!drawer.id) {
      while (document.getElementById("mobile-menu-" + id)) id++;
      drawer.id = "mobile-menu-" + id;
    }
    if (toggle.tagName !== "BUTTON") {
      toggle.setAttribute("role", "button");
      toggle.tabIndex = 0;
      toggle.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) toggle.click();
      });
    }
    if (!toggle.hasAttribute("aria-label")) toggle.setAttribute("aria-label", "Menu");
    toggle.setAttribute("aria-controls", drawer.id);
    toggle.setAttribute("aria-expanded", "false");
    // The translate animation alone leaves off-screen links in the tab order.
    drawer.inert = true;
    var bodyOverflow;
    var startedWasInert;

    var lineTop = toggle.querySelector(".m-line-2");
    var lineMid = toggle.querySelector(".m-line-2-2");
    var lineBot = toggle.querySelector(".m-line-3-2");
    var logo = nav.querySelector(".logo-embed");
    var drawerStyleState = null;

    [lineTop, lineMid, lineBot].forEach(function (line) {
      if (line)
        line.style.transition = "transform 0.3s ease, opacity 0.3s ease";
    });

    Object.assign(drawer.style, {
      display: "block",
      transform: "translateX(100%)",
      transition: "transform 0.4s ease",
    });

    function morphToX() {
      if (lineTop) lineTop.style.transform = "translateY(7px) rotate(45deg)";
      if (lineBot) lineBot.style.transform = "translateY(-6px) rotate(-45deg)";
      if (lineMid) lineMid.style.opacity = "0";
    }

    function morphToBurger() {
      if (lineTop) lineTop.style.transform = "translateY(0) rotate(0deg)";
      if (lineBot) lineBot.style.transform = "translateY(0) rotate(0deg)";
      if (lineMid) lineMid.style.opacity = "1";
    }

    function applyOpenColors() {
      if (!drawerStyleState) {
        drawerStyleState = {
          lineTopBackground: lineTop ? lineTop.style.backgroundColor : "",
          lineMidBackground: lineMid ? lineMid.style.backgroundColor : "",
          lineBotBackground: lineBot ? lineBot.style.backgroundColor : "",
          logoColor: logo ? logo.style.color : "",
        };
      }

      [lineTop, lineMid, lineBot].forEach(function (line) {
        if (line) line.style.backgroundColor = "#000000";
      });

      if (logo) logo.style.color = "rgb(254, 80, 0)";
    }

    function restoreClosedColors() {
      if (!drawerStyleState) return;

      if (lineTop)
        lineTop.style.backgroundColor = drawerStyleState.lineTopBackground;
      if (lineMid)
        lineMid.style.backgroundColor = drawerStyleState.lineMidBackground;
      if (lineBot)
        lineBot.style.backgroundColor = drawerStyleState.lineBotBackground;
      if (logo) logo.style.color = drawerStyleState.logoColor;

      drawerStyleState = null;
    }

    function openDrawer() {
      if (!drawer.classList.contains("is-open")) {
        bodyOverflow = document.body.style.overflow;
        if (startedBtn) startedWasInert = startedBtn.inert;
      }
      drawer.inert = false;
      toggle.setAttribute("aria-expanded", "true");
      nav.classList.add("is-mobile-drawer-open");
      applyOpenColors();
      drawer.style.transition = "transform 0.4s ease";
      drawer.style.transform = "translateX(0%)";
      drawer.classList.add("is-open");
      toggle.classList.add("is-active");
      document.body.style.overflow = "hidden";
      morphToX();
      if (startedBtn) {
        startedBtn.inert = true;
        startedBtn.style.opacity = "0";
        startedBtn.style.pointerEvents = "none";
      }
    }

    function closeDrawer() {
      if (!drawer.classList.contains("is-open")) return;
      dragging = false;
      toggle.setAttribute("aria-expanded", "false");
      if (drawer.contains(document.activeElement) && isRendered(toggle)) {
        toggle.focus({ preventScroll: true });
      }
      drawer.inert = true;
      drawer.style.transition = "transform 0.4s ease";
      drawer.style.transform = "translateX(100%)";
      drawer.classList.remove("is-open");
      toggle.classList.remove("is-active");
      document.body.style.overflow = bodyOverflow;
      morphToBurger();
      restoreClosedColors();
      nav.classList.remove("is-mobile-drawer-open");
      if (startedBtn) {
        startedBtn.inert = startedWasInert;
        startedBtn.style.opacity = "";
        startedBtn.style.pointerEvents = "";
      }
    }

    toggle.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      drawer.classList.contains("is-open") ? closeDrawer() : openDrawer();
    });

    // Keep keyboard focus inside the full-screen menu and its close button.
    nav.addEventListener("keydown", function (event) {
      if (!drawer.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab") return;
      var controls = drawer.querySelectorAll("a[href], button, input, select, textarea, [tabindex]");
      var last = toggle;
      for (var i = controls.length - 1; i >= 0; i--) {
        var el = controls[i];
        if (el.tabIndex >= 0 && !el.disabled && !el.closest("[inert]") && isRendered(el)) {
          last = el;
          break;
        }
      }
      if (event.shiftKey ? event.target === toggle : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : toggle).focus();
      }
    });

    window.addEventListener("resize", function () {
      if (drawer.classList.contains("is-open") && !isRendered(toggle)) closeDrawer();
    });

    drawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeDrawer);
    });

    var startX = 0;
    var currentX = 0;
    var dragging = false;

    drawer.addEventListener(
      "touchstart",
      function (event) {
        if (!drawer.classList.contains("is-open")) return;
        startX = event.touches[0].clientX;
        currentX = startX;
        dragging = true;
        drawer.style.transition = "none";
      },
      { passive: true },
    );

    drawer.addEventListener(
      "touchmove",
      function (event) {
        if (!dragging) return;
        currentX = event.touches[0].clientX;
        var delta = currentX - startX;
        if (delta > 0) {
          drawer.style.transform = "translateX(" + delta + "px)";
        }
      },
      { passive: true },
    );

    drawer.addEventListener("touchend", function () {
      if (!dragging) return;
      dragging = false;
      var delta = currentX - startX;
      var threshold = drawer.offsetWidth * 0.3;
      delta > threshold ? closeDrawer() : openDrawer();
    });
  }

  function initMobileDrawers() {
    var pending = false;
    document.querySelectorAll(".nav-2").forEach(function (nav) {
      if (nav.dataset.mobileDrawerInit) return;
      if (!isRendered(nav)) {
        pending = true;
        return;
      }
      setupMobileDrawer(nav);
    });
    return pending;
  }

  // Navs can be hidden at DOMContentLoaded (experiment variants revealed
  // later, embed CSS applying late), so keep retrying until every .nav-2
  // is initialized instead of relying on a resize to try again.
  var drawerRetryTimer = null;

  function initMobileDrawersWithRetry() {
    if (drawerRetryTimer) return;
    if (!initMobileDrawers()) return;
    var attempts = 0;
    drawerRetryTimer = setInterval(function () {
      attempts += 1;
      if (!initMobileDrawers() || attempts >= 20) {
        clearInterval(drawerRetryTimer);
        drawerRetryTimer = null;
      }
    }, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMobileDrawersWithRetry, {
      once: true,
    });
  } else {
    initMobileDrawersWithRetry();
  }

  window.addEventListener("resize", function () {
    setTimeout(initMobileDrawersWithRetry, 150);
  });
})();

// ============================================================================
// COPYRIGHT YEAR + INTERACTION-LOADED SCRIPTS (timed-tabs, navbar)
// ============================================================================
(function () {
  var scriptsLoaded = false;
  var loadedScripts = {};

  function loadScript(src, callback) {
    if (!src) return;

    if (loadedScripts[src]) {
      if (typeof callback === "function") callback();
      return;
    }

    var existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      loadedScripts[src] = true;
      if (typeof callback === "function") {
        if (existing.hasAttribute("data-loaded")) callback();
        else existing.addEventListener("load", callback, { once: true });
      }
      return;
    }

    var script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = function () {
      loadedScripts[src] = true;
      script.setAttribute("data-loaded", "true");
      if (typeof callback === "function") callback();
    };
    document.body.appendChild(script);
  }

  function updateCopyrightYear() {
    var year = new Date().getFullYear();
    document.querySelectorAll("#copyright").forEach(function (element) {
      element.textContent = "© " + year;
    });
  }

  function loadScriptsOnInteraction() {
    if (scriptsLoaded) return;
    scriptsLoaded = true;

    updateCopyrightYear();
    loadScript(
      "https://cdn.jsdelivr.net/gh/long-view-labs/webflow@v2.623.7/timed-tabs.js",
    );
  }

  function loadNavbarScripts() {
    loadScript(
      "https://cdn.jsdelivr.net/gh/long-view-labs/webflow@v2.623.7/navbar.js",
    );
  }

  updateCopyrightYear();
  loadNavbarScripts();

  if (window.jQuery) {
    jQuery(window).one("scroll touchstart mousemove", loadScriptsOnInteraction);
  } else {
    ["scroll", "touchstart", "mousemove"].forEach(function (eventName) {
      window.addEventListener(eventName, loadScriptsOnInteraction, {
        once: true,
        passive: true,
      });
    });
  }
})();

// ============================================================================
// LINKEDIN INSIGHT TAG (loads on first interaction / 10s fallback)
// The <noscript> tracking pixel stays in the Webflow footer stub.
// ============================================================================
(function () {
  window._linkedin_partner_id = "8614857";
  window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
  window._linkedin_data_partner_ids.push(window._linkedin_partner_id);

  if (!window.lintrk) {
    window.lintrk = function (a, b) {
      window.lintrk.q.push([a, b]);
    };
    window.lintrk.q = [];
  }
  window.__nourishRunDeferred(function () {
    var s = document.getElementsByTagName("script")[0];
    var b = document.createElement("script");
    b.type = "text/javascript";
    b.async = true;
    b.src = "https://snap.licdn.com/li.lms-analytics/insight.min.js";
    s.parentNode.insertBefore(b, s);
  });
})();

// ============================================================================
// DUAL-DOMAIN LINK REWRITER (usenourish.com -> current apex)
// ============================================================================
(function () {
  function updateLinks() {
    var apex = window.__nourish_apex || "nourish.com";
    document
      .querySelectorAll("a[href*='usenourish.com']")
      .forEach(function (link) {
        link.href = link.href.replace(/usenourish\.com/g, apex);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateLinks, {
      once: true,
    });
  } else {
    updateLinks();
  }
})();

// ============================================================================
// GSAP SCROLL REVEALS (data-slide-up / data-fade-in / data-slide-up-group)
// The global head adds a `js-anim` class on <html> plus CSS that hides these
// elements from first paint; GSAP takes over from that state, so there is no
// visible-then-hidden flash. Init is idempotent (same dataset flags as the
// home/paid page footers), so running on pages that also carry the page-level
// copy is harmless.
// ============================================================================
(function () {
  function rendered(el) {
    if (!el || !el.isConnected) return false;

    var node = el;
    while (node && node.nodeType === 1) {
      var style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden")
        return false;
      node = node.parentElement;
    }

    var rect = el.getBoundingClientRect();
    return rect.width > 20 && rect.height > 20;
  }

  function initScrollReveals() {
    if (!window.gsap || !window.ScrollTrigger) {
      // Without GSAP the head CSS would hide this content forever — unhide.
      document.documentElement.classList.remove("js-anim");
      return;
    }
    gsap.registerPlugin(ScrollTrigger);

    document.querySelectorAll("[data-fade-in]").forEach(function (group) {
      if (!rendered(group) || group.dataset.initFade) return;
      group.dataset.initFade = "true";

      var selector = group.getAttribute("data-fade-target");
      var items = selector
        ? group.querySelectorAll(selector)
        : group.children;
      if (!items.length) return;

      gsap.set(items, {
        opacity: 0,
        y: parseFloat(group.dataset.fadeY) || 24,
      });

      gsap.to(items, {
        opacity: 1,
        y: 0,
        duration: parseFloat(group.dataset.fadeDuration) || 0.8,
        ease: "power2.out",
        stagger: parseFloat(group.dataset.fadeStagger) || 0.12,
        scrollTrigger: {
          trigger: group,
          start: group.dataset.fadeStart || "top 80%",
          once: true,
        },
      });
    });

    document.querySelectorAll("[data-slide-up]").forEach(function (el) {
      if (!rendered(el) || el.dataset.initSlide) return;
      el.dataset.initSlide = "true";

      gsap.set(el, {
        opacity: 0,
        y: parseFloat(el.dataset.slideY) || 40,
      });

      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: parseFloat(el.dataset.slideDuration) || 0.9,
        ease: "power3.out",
        scrollTrigger: {
          trigger: el,
          start: el.dataset.slideStart || "top 85%",
          once: true,
        },
      });
    });

    document
      .querySelectorAll("[data-slide-up-group]")
      .forEach(function (group) {
        if (!rendered(group) || group.dataset.initSlideGroup) return;
        group.dataset.initSlideGroup = "true";

        var selector =
          group.getAttribute("data-slide-target") || "h1,h2,h3,h4,h5,h6";
        group.querySelectorAll(selector).forEach(function (el) {
          if (el.dataset.initSlide) return;
          el.dataset.initSlide = "true";

          gsap.set(el, {
            opacity: 0,
            y: parseFloat(el.dataset.slideY || group.dataset.slideY) || 40,
          });

          gsap.to(el, {
            opacity: 1,
            y: 0,
            duration:
              parseFloat(
                el.dataset.slideDuration || group.dataset.slideDuration,
              ) || 0.9,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start:
                el.dataset.slideStart ||
                group.dataset.slideStart ||
                "top 85%",
              once: true,
            },
          });
        });
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initScrollReveals, {
      once: true,
    });
  } else {
    initScrollReveals();
  }

  // Second pass after full load catches elements that only become rendered
  // once late scripts/sliders finish laying out.
  window.addEventListener("load", initScrollReveals, { once: true });
})();

// Shared Webflow accessibility repairs. Does not navigate or modify tracking attributes.
(function () {
  function enhance() {
    document.querySelectorAll('iframe.lazyload[data-src]').forEach(function (frame) {
      if (frame.title.trim() || frame.hasAttribute('aria-label') || frame.hasAttribute('aria-labelledby')) return;
      if (/^https:\/\/signup\.(?:use)?nourish\.com\/providers\/?(?:[?#]|$)/.test(frame.dataset.src)) {
        frame.title = 'Nourish dietitian directory';
      }
    });

    const names = {
      '/insurance-dietitians/unitedhealthcare': 'UnitedHealthcare',
      '/insurance-dietitians/cigna': 'Cigna',
      '/insurance-dietitians/medicare': 'Medicare',
      '/insurance-dietitians/blue-cross-blue-shield': 'Blue Cross Blue Shield'
    };
    document.querySelectorAll('a[href^="/insurance-dietitians/"] > img.logos_image-2[alt=""]').forEach(function (image) {
      const link = image.parentElement;
      if (link.pathname === '/insurance-dietitians/blue-cross-blue-shield' && !image.classList.contains('blue-cross')) return;
      if (link.children.length === 1 && !link.textContent.trim() && !link.title &&
          !link.hasAttribute('aria-label') && !link.hasAttribute('aria-labelledby') &&
          link.origin === location.origin && names[link.pathname]) {
        link.setAttribute('aria-label', names[link.pathname]);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enhance, {once: true});
  else enhance();
})();
