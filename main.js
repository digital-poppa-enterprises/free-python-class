/**
 * main.js — Digital Poppa Academy
 * =================================
 * All client-side behaviour for the static site.
 * No framework, no build step — plain ES2017+ JavaScript.
 *
 * Sections:
 *   1. Setup / cached DOM references
 *   2. Mobile navigation menu
 *   3. Scroll-reveal animations (IntersectionObserver)
 *   4. Accordions (FAQ + Learning Path)
 *   5. Reservation form (validation + local success state)
 *   6. Desktop sticky-form dock updater
 *   7. Floating CTA button (mobile/tablet)
 *   8. Modal dialog (open / close / focus management)
 *
 * To add real form submissions (email or spreadsheet):
 *   Replace the handleFormSubmit() function body with a
 *   fetch() call to Formspree or Web3Forms. The validation
 *   step above it stays the same.
 */

// Wrap everything in an IIFE so no variables leak to global scope.
(() => {

  // ============================================================
  // 1. SETUP — cached references and constants
  // ============================================================

  /** True when the OS/browser prefers reduced motion */
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Pre-filled WhatsApp enquiry link so users land with context */
  const whatsappUrl =
    "https://wa.me/2348100702509?text=I%20am%20here%20to%20inquire%20about%20the%20free%20Python%20programming%20lessons";

  // DOM references — queried once and reused
  const header      = document.querySelector("[data-header]");
  const menuToggle  = document.querySelector(".menu-toggle");
  const mobileMenu  = document.querySelector("#mobile-menu");
  const floatingCta = document.querySelector(".floating-cta");
  const dialog      = document.querySelector("#reserve-dialog");
  const formColumn  = document.querySelector("#reserve-column");
  const heroSheet   = document.querySelector("#reserve");
  const reserveForm = document.querySelector(".registration-sheet");
  const finalCta    = document.querySelector(".final-cta");


  // ============================================================
  // 2. MOBILE NAVIGATION MENU
  //    Toggle the [hidden] attribute and aria-expanded on click.
  //    Clicking any link inside the menu closes it automatically.
  // ============================================================

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";

      // Flip the expanded state
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      mobileMenu.hidden = isOpen;

      // Update the accessible label for screen readers
      const label = menuToggle.querySelector(".sr-only");
      if (label) label.textContent = isOpen ? "Open menu" : "Close menu";
    });

    // Close menu when any nav link is clicked (smooth-scroll takes over)
    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        menuToggle.setAttribute("aria-expanded", "false");
        mobileMenu.hidden = true;
      });
    });
  }


  // ============================================================
  // 3. SCROLL-REVEAL ANIMATIONS
  //    Elements with class .reveal fade + slide in once they
  //    enter the viewport. .reveal-delay-{1-3} stagger siblings.
  //
  //    If the user prefers reduced motion OR IntersectionObserver
  //    is unavailable, every element is made visible immediately.
  // ============================================================

  const revealItems = document.querySelectorAll(".reveal");

  if (reducedMotion || !("IntersectionObserver" in window)) {
    // Skip animation — show everything right away
    revealItems.forEach((item) => item.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            // Add the visible class and stop watching — animation is one-shot
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,      // trigger when 12 % of the element is visible
        rootMargin: "0px 0px -35px", // slightly before the bottom edge
      }
    );

    revealItems.forEach((item) => revealObserver.observe(item));
  }


  // ============================================================
  // 4. ACCORDIONS (FAQ + LEARNING PATH)
  //    Both accordions share the same logic via setAccordionState().
  //    Only one item can be open at a time within each group.
  //    HTML structure expected per item:
  //      <article class="faq-item | path-item">
  //        <button class="faq-trigger | path-trigger" aria-expanded="…" aria-controls="…">
  //        <div class="faq-answer | path-detail" [hidden]>
  // ============================================================

  /**
   * Update a single accordion item's open/closed state.
   * @param {Element} item    - The <article> wrapper
   * @param {boolean} open    - Whether this item should be open
   * @param {Element} trigger - The <button> that controls it
   * @param {Element} panel   - The content <div>
   */
  function setAccordionState(item, open, trigger, panel) {
    item.classList.toggle("is-open", open);
    trigger.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;

    // Swap the ± indicator character (last <span> inside the trigger)
    const toggle = trigger.querySelector("span:last-child");
    if (toggle) toggle.textContent = open ? "−" : "+";
  }

  /**
   * Wire up an accordion group.
   * @param {string} listSelector    - Selector for the wrapper element
   * @param {string} itemSelector    - Selector for each item
   * @param {string} triggerSelector - Selector for the button inside each item
   * @param {string} panelSelector   - Selector for the content panel inside each item
   */
  function initAccordion(listSelector, itemSelector, triggerSelector, panelSelector) {
    document.querySelectorAll(listSelector).forEach((list) => {
      const items = [...list.querySelectorAll(itemSelector)];

      items.forEach((item) => {
        const trigger = item.querySelector(triggerSelector);
        const panel   = item.querySelector(panelSelector);
        if (!trigger || !panel) return;

        trigger.addEventListener("click", () => {
          // The clicked item toggles; all others close
          const nextState = trigger.getAttribute("aria-expanded") !== "true";

          items.forEach((other) => {
            const otherTrigger = other.querySelector(triggerSelector);
            const otherPanel   = other.querySelector(panelSelector);
            if (otherTrigger && otherPanel) {
              setAccordionState(
                other,
                other === item && nextState, // only the clicked item can open
                otherTrigger,
                otherPanel
              );
            }
          });
        });
      });
    });
  }

  // FAQ accordion
  initAccordion("[data-faq-list]",  ".faq-item",  ".faq-trigger",  ".faq-answer");

  // Learning path accordion
  initAccordion("[data-path-list]", ".path-item", ".path-trigger", ".path-detail");


  // ============================================================
  // 5. RESERVATION FORM
  //    Two instances exist: the sticky sidebar form and the modal
  //    form. Both share the class .js-reserve-form and are handled
  //    by the same listeners below.
  //
  //    On submit:
  //      a) Validate required fields
  //      b) Show a local success message with a WhatsApp CTA
  //      c) Disable the submit button and make fields read-only
  //
  //    TO ADD REAL SUBMISSIONS replace the body of handleFormSubmit()
  //    with a fetch() POST to Formspree or Web3Forms.
  // ============================================================

  /**
   * Validate a form's required fields.
   * Marks invalid fields with aria-invalid="true" and focuses the first one.
   * @param {HTMLFormElement} form
   * @returns {boolean} true if all required fields are filled and valid
   */
  function validateForm(form) {
    const requiredFields = [...form.querySelectorAll("[required]")];
    let firstInvalid = null;

    requiredFields.forEach((field) => {
      // checkValidity() catches email format; also reject whitespace-only
      const valid = field.checkValidity() && field.value.trim() !== "";
      field.setAttribute("aria-invalid", String(!valid));
      if (!valid && !firstInvalid) firstInvalid = field;
    });

    if (firstInvalid) {
      firstInvalid.focus();
      const status = form.querySelector(".form-status");
      status.className = "form-status is-error";
      status.textContent = "Please add the missing detail so we know how to follow up.";
      return false;
    }

    return true;
  }

  /**
   * Handle a valid form submission.
   * Currently: show a local success state + WhatsApp link.
   *
   * To wire up real email delivery:
   *   1. Sign up at https://formspree.io (free tier = 50 submissions/month)
   *   2. Create a form and copy your endpoint, e.g. https://formspree.io/f/xnqkyzab
   *   3. Replace this function body with:
   *
   *      const data = new FormData(form);
   *      const res = await fetch("https://formspree.io/f/YOUR_ID", {
   *        method: "POST",
   *        body: data,
   *        headers: { Accept: "application/json" },
   *      });
   *      if (res.ok) { // show success } else { // show error }
   *
   * @param {HTMLFormElement} form
   */
  function handleFormSubmit(form) {
    const data     = new FormData(form);
    const fullName = data.get("fullName") || "there";
    const status   = form.querySelector(".form-status");

    // Sanitise the name for safe HTML insertion (strip < and >)
    const safeName = String(fullName).replace(/[<>]/g, "");

    // Show success message with inline WhatsApp link
    status.className   = "form-status is-success";
    status.innerHTML   = `Thanks, ${safeName}. We received your interest and will contact you about the free Python lessons. <a href="${whatsappUrl}" target="_blank" rel="noopener">Continue on WhatsApp</a>`;

    // Disable submit and lock fields so the user can't re-submit
    form.querySelector('button[type="submit"]').disabled = true;
    form.querySelectorAll("input, select, textarea").forEach((field) => {
      field.setAttribute("readonly", "readonly");
    });

    // Hide the floating CTA once a form is submitted
    if (floatingCta) floatingCta.classList.remove("is-visible");
  }

  // Wire up all .js-reserve-form instances
  document.querySelectorAll(".js-reserve-form").forEach((form) => {
    // Clear aria-invalid as the user corrects each field
    form.addEventListener("input", (event) => {
      if (event.target.matches("input, select, textarea")) {
        event.target.removeAttribute("aria-invalid");
      }
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault(); // prevent page reload
      if (!validateForm(form)) return;
      handleFormSubmit(form);
    });
  });


  // ============================================================
  // 6. DESKTOP STICKY-FORM DOCK UPDATER
  //    On desktop, the form lives in a sticky right column managed
  //    entirely by CSS (position: sticky). This function exists to
  //    clear any leftover .is-docked classes from earlier versions
  //    of the layout that used fixed positioning instead.
  //    It fires on scroll, resize, and load.
  // ============================================================

  function updateDesktopDock() {
    if (!heroSheet || !formColumn) return;
    // Remove legacy docking classes — CSS sticky handles everything now
    heroSheet.classList.remove("is-docked");
    formColumn.classList.remove("is-docked");
    formColumn.style.removeProperty("--sheet-height");
  }

  // Throttle via requestAnimationFrame so it doesn't fire every pixel
  let dockFrame;
  const scheduleDockUpdate = () => {
    if (dockFrame) return;
    dockFrame = requestAnimationFrame(() => {
      dockFrame = null;
      updateDesktopDock();
    });
  };

  window.addEventListener("scroll", scheduleDockUpdate, { passive: true });
  window.addEventListener("resize", scheduleDockUpdate);
  window.addEventListener("load", updateDesktopDock);
  updateDesktopDock(); // run once immediately


  // ============================================================
  // 7. FLOATING CTA BUTTON (mobile / tablet only, ≤ 1024 px)
  //    Shows the "Apply Now" pill after:
  //      - The inline reservation form has scrolled above the fold
  //    Hides it again when:
  //      - The final CTA section is visible (it has its own CTA)
  //      - The screen is wide enough to see the sticky sidebar form
  // ============================================================

  function updateFloatingCta() {
    if (!floatingCta || !reserveForm || !finalCta) return;

    const responsive     = window.matchMedia("(max-width: 1024px)").matches;
    const headerHeight   = header ? header.getBoundingClientRect().height : 0;
    const formRect       = reserveForm.getBoundingClientRect();
    const finalRect      = finalCta.getBoundingClientRect();

    // Form has scrolled above the sticky header
    const formPassed        = formRect.bottom <= headerHeight;
    // Final CTA section hasn't entered the viewport yet
    const finalCtaNotReached = finalRect.top > window.innerHeight;

    floatingCta.classList.toggle(
      "is-visible",
      responsive && formPassed && finalCtaNotReached
    );
  }

  // Throttle via requestAnimationFrame
  let floatingFrame;
  const scheduleFloatingUpdate = () => {
    if (floatingFrame) return;
    floatingFrame = requestAnimationFrame(() => {
      floatingFrame = null;
      updateFloatingCta();
    });
  };

  window.addEventListener("scroll", scheduleFloatingUpdate, { passive: true });
  window.addEventListener("resize", scheduleFloatingUpdate);
  window.addEventListener("load", updateFloatingCta);
  updateFloatingCta(); // run once immediately


  // ============================================================
  // 8. MODAL DIALOG — accessible open / close
  //    Uses the native <dialog> element for built-in:
  //      - backdrop rendering
  //      - Escape key support (via the "cancel" event)
  //      - focus trapping (browsers handle this natively)
  //    We supplement with:
  //      - Focus returning to the trigger that opened the dialog
  //      - Closing when clicking outside the dialog sheet
  //      - body overflow: hidden while the modal is open
  // ============================================================

  /** The element that last opened the modal — focus returns here on close */
  let lastTrigger = null;

  /**
   * Open the reservation modal.
   * @param {Element} trigger - The button that was clicked
   */
  const openModal = (trigger) => {
    if (!dialog || typeof dialog.showModal !== "function") return;
    lastTrigger = trigger;
    dialog.showModal();
    document.body.classList.add("modal-open"); // prevents background scroll

    // Move focus to the first input after the opening animation frame
    const firstInput = dialog.querySelector("input");
    if (firstInput) window.setTimeout(() => firstInput.focus(), 0);
  };

  /**
   * Close the reservation modal and restore focus to the trigger.
   */
  const closeModal = () => {
    if (!dialog || !dialog.open) return;
    dialog.close();
    document.body.classList.remove("modal-open");
    if (lastTrigger) lastTrigger.focus(); // return focus for keyboard users
  };

  // Open modal when any [data-open-modal] element is clicked
  document
    .querySelectorAll("[data-open-modal]")
    .forEach((trigger) =>
      trigger.addEventListener("click", () => openModal(trigger))
    );

  // Close modal when any [data-close-modal] element is clicked
  document
    .querySelectorAll("[data-close-modal]")
    .forEach((trigger) => trigger.addEventListener("click", closeModal));

  if (dialog) {
    // Handle the native Escape key event (fires "cancel" on <dialog>)
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault(); // prevent default close so we can run closeModal()
      closeModal();
    });

    // Close when the user clicks the dark backdrop (outside the sheet)
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeModal();
    });
  }

})(); // end IIFE
