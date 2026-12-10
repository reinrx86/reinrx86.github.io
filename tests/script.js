
(() => {
  const DOCUMENT_URL =
    "https://docs.google.com/document/d/e/2PACX-1vRrzK2ezUBrjyBwexa5CJIve92M-L-BjfQTCTRsXkEHQ3mnjMHB4rkqqH-z_0HquCigasNe7I7zuPTX/pub";

  const bookElement = document.getElementById("book");
  const status = document.getElementById("status");
  const heading = document.getElementById("book-heading");

  const previousButton = document.getElementById("previous-button");
  const nextButton = document.getElementById("next-button");
  const counter = document.getElementById("page-counter");
  const fullscreenButton = document.getElementById("fullscreen-button");

  let pageFlip = null;

  const PAGE_WIDTH = 430;
  const PAGE_HEIGHT = 557;

  function updateControls() {
    if (!pageFlip) return;

    const current = pageFlip.getCurrentPageIndex();
    const total = pageFlip.getPageCount();

    previousButton.disabled = current <= 0;
    nextButton.disabled = current >= total - 1;

    counter.textContent =
      `Página ${current + 1} de ${total}`;
  }

  function createPage(content, number) {
    const page = document.createElement("div");
    page.className = "page";

    const inner = document.createElement("div");
    inner.className = "page-content";
    inner.innerHTML = content;

    if (number > 0) {
      const pageNumber = document.createElement("span");
      pageNumber.className = "page-number";
      pageNumber.textContent = number;
      inner.appendChild(pageNumber);
    }

    page.appendChild(inner);
    return page;
  }

  function isPageBreak(element) {
    if (!(element instanceof HTMLElement)) return false;

    const style = element.getAttribute("style") || "";
    const className = String(element.className || "");

    return (
      /page-break-before\s*:\s*always/i.test(style) ||
      /break-before\s*:\s*page/i.test(style) ||
      /page-break-after\s*:\s*always/i.test(style) ||
      /break-after\s*:\s*page/i.test(style) ||
      /page[-_ ]?break/i.test(className) ||
      element.tagName === "HR"
    );
  }

  function extractPages(html) {
    const parser = new DOMParser();
    const documentSource = parser.parseFromString(html, "text/html");

    const source = documentSource.body;

    // Conserva los estilos que acompañan al HTML publicado.
    documentSource.querySelectorAll("style").forEach(style => {
      const copy = document.createElement("style");
      copy.textContent = style.textContent;
      document.head.appendChild(copy);
    });

    const pages = [];
    let current = document.createElement("div");

    function finishPage() {
      if (current.innerHTML.trim()) {
        pages.push(current.innerHTML);
        current = document.createElement("div");
      }
    }

    [...source.children].forEach(element => {
      if (isPageBreak(element)) {
        finishPage();
        return;
      }

      current.appendChild(element.cloneNode(true));
    });

    finishPage();

    return pages;
  }

  function paginateContent(blocks) {
    const pages = [];

    const measure = document.createElement("div");

    Object.assign(measure.style, {
      position: "fixed",
      left: "-10000px",
      top: "0",
      width: `${PAGE_WIDTH - 86}px`,
      height: `${PAGE_HEIGHT - 90}px`,
      overflow: "hidden",
      padding: "0",
      fontFamily: "Georgia, serif",
      fontSize: "14px",
      lineHeight: "1.55"
    });

    document.body.appendChild(measure);

    let current = document.createElement("div");

    function finishPage() {
      if (current.innerHTML.trim()) {
        pages.push(current.innerHTML);
        current = document.createElement("div");
      }
    }

    for (const block of blocks) {
      const test = document.createElement("div");
      test.innerHTML = current.innerHTML;
      test.appendChild(block.cloneNode(true));

      measure.innerHTML = test.innerHTML;

      if (measure.scrollHeight <= measure.clientHeight) {
        current.appendChild(block.cloneNode(true));
        continue;
      }

      finishPage();

      measure.innerHTML = block.outerHTML;

      if (measure.scrollHeight <= measure.clientHeight) {
        current.appendChild(block.cloneNode(true));
      } else {
        // No cortar una imagen o tabla de forma arbitraria.
        current.appendChild(block.cloneNode(true));
        finishPage();
      }
    }

    finishPage();
    measure.remove();

    return pages;
  }

  function renderBook(pages) {
    if (pageFlip) {
      pageFlip.destroy();
      pageFlip = null;
    }

    bookElement.innerHTML = "";

    pages.forEach((html, index) => {
      bookElement.appendChild(createPage(html, index + 1));
    });

    pageFlip = new St.PageFlip(bookElement, {
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      size: "stretch",
      minWidth: 280,
      maxWidth: 860,
      minHeight: 360,
      maxHeight: 1114,
      showCover: true,
      usePortrait: true,
      drawShadow: true,
      flippingTime: 850,
      maxShadowOpacity: 0.4,
      mobileScrollSupport: false,
      autoSize: true
    });

    pageFlip.loadFromHTML(
      bookElement.querySelectorAll(".page")
    );

    pageFlip.on("flip", updateControls);
    pageFlip.on("changeState", updateControls);

    updateControls();
  }

  async function loadDocument() {
    status.textContent = "Intentando leer el documento publicado...";

    try {
      const response = await fetch(
        DOCUMENT_URL + "?embedded=true",
        { method: "GET", mode: "cors" }
      );

      if (!response.ok) {
        throw new Error(`Google respondió HTTP ${response.status}`);
      }

      const html = await response.text();

      if (!html || html.length < 100) {
        throw new Error("Google no entregó contenido suficiente.");
      }

      const detectedPages = extractPages(html);

      if (!detectedPages.length) {
        throw new Error("No se encontró contenido para mostrar.");
      }

      // Si Google conserva saltos de página, se respetan.
      // Si no, se crea una paginación visual aproximada.
      const pages = paginateContent(
        detectedPages.flatMap(htmlPage => {
          const parsed = new DOMParser().parseFromString(
            htmlPage,
            "text/html"
          );

          return [...parsed.body.children];
        })
      );

      renderBook(pages);

      status.textContent =
        `Documento cargado. Se generaron ${pages.length} páginas.`;

      if (detectedPages.length === 1) {
        status.textContent +=
          " Google no expuso los saltos de página originales; la paginación es aproximada.";
      }

    } catch (error) {
      console.error(error);

      status.textContent =
        "No se pudo leer el contenido desde JavaScript. Google puede estar bloqueando la lectura externa.";

      const fallback = document.createElement("iframe");

      fallback.src = DOCUMENT_URL + "?embedded=true";
      fallback.title = "Documento original de Noverion";
      fallback.className = "document-fallback";

      fallback.style.width = "min(90vw, 800px)";
      fallback.style.height = "75vh";
      fallback.style.border = "1px solid #555";
      fallback.style.background = "white";

      bookElement.replaceWith(fallback);
      counter.textContent = "Vista del documento original";
    }
  }

  previousButton.addEventListener("click", () => {
    if (pageFlip) pageFlip.flipPrev();
  });

  nextButton.addEventListener("click", () => {
    if (pageFlip) pageFlip.flipNext();
  });

  fullscreenButton.addEventListener("click", async () => {
    const reader = document.querySelector(".reader");

    if (!document.fullscreenElement) {
      await reader.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  });

  if (window.St && window.St.PageFlip) {
    loadDocument();
  } else {
    status.textContent =
      "No se pudo cargar el motor de animación. Revisa tu conexión.";
  }
})();
