

(() => {
  const DOCUMENT_URL =
    "https://docs.google.com/document/d/e/2PACX-1vRrzK2ezUBrjyBwexa5CJIve92M-L-BjfQTCTRsXkEHQ3mnjMHB4rkqqH-z_0HquCigasNe7I7zuPTX/pub";

  const bookElement = document.getElementById("book");
  const status = document.getElementById("status");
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

    counter.textContent = `Página ${current + 1} de ${total}`;
  }

  function createPage(content, number) {
    const page = document.createElement("div");
    page.className = "page";

    const inner = document.createElement("div");
    inner.className = "page-content";
    inner.innerHTML = content;

    page.appendChild(inner);
    return page;
  }

  function isRealPageBreak(element) {
    if (!(element instanceof HTMLElement)) return false;

    const style = element.getAttribute("style") || "";

    return (
      element.tagName === "HR" &&
      (
        /page-break-before\s*:\s*always/i.test(style) ||
        /break-before\s*:\s*page/i.test(style) ||
        /page-break-after\s*:\s*always/i.test(style) ||
        /break-after\s*:\s*page/i.test(style)
      )
    );
  }

  function extractPages(html) {
    const parser = new DOMParser();
    const sourceDocument = parser.parseFromString(html, "text/html");

    // Conservamos los estilos originales de Google Docs.
    sourceDocument.querySelectorAll("style").forEach(style => {
      const copy = document.createElement("style");
      copy.textContent = style.textContent;
      document.head.appendChild(copy);
    });

    const source = sourceDocument.querySelector(".doc-content");

    if (!source) {
      throw new Error("No se encontró el contenido publicado de Google Docs.");
    }

    const pages = [];
    let current = document.createElement("div");

    function finishPage() {
      const content = current.innerHTML.trim();

      if (content) {
        pages.push(content);
      }

      current = document.createElement("div");
    }

    [...source.children].forEach(element => {
      // Salto de página que ocupa un elemento independiente.
      if (isRealPageBreak(element)) {
        finishPage();
        return;
      }

      const clone = element.cloneNode(true);

      // Google Docs también puede colocar el salto dentro de un título
      // o párrafo. En ese caso, terminamos la página después de ese bloque.
      const internalBreaks = [
        ...clone.querySelectorAll("hr")
      ].filter(isRealPageBreak);

      if (internalBreaks.length) {
        internalBreaks.forEach(hr => hr.remove());

        if (clone.innerHTML.trim()) {
          current.appendChild(clone);
        }

        finishPage();
      } else {
        current.appendChild(clone);
      }
    });

    finishPage();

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
    status.textContent = "Leyendo documento de Google Docs...";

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
        throw new Error("El documento no entregó contenido suficiente.");
      }

      const pages = extractPages(html);

      if (!pages.length) {
        throw new Error("No se encontraron páginas en el documento.");
      }

      // Importante: no volvemos a paginar por altura.
      // Cada fragmento corresponde a una página delimitada por Google Docs.
      renderBook(pages);

      status.textContent =
        `Documento cargado correctamente: ${pages.length} páginas detectadas.`;

    } catch (error) {
      console.error(error);

      status.textContent =
        "No se pudo procesar el documento. Revisa la consola para ver el error.";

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
