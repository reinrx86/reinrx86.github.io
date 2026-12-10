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

  const CONTENT_WIDTH = 350.4;
  const CONTENT_HEIGHT = 497.2;

  function updateControls() {
    if (!pageFlip) return;

    const current = pageFlip.getCurrentPageIndex();
    const total = pageFlip.getPageCount();

    previousButton.disabled = current <= 0;
    nextButton.disabled = current >= total - 1;

    counter.textContent = `Página ${current + 1} de ${total}`;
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

    // Copiamos los estilos originales publicados por Google Docs.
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
      if (isRealPageBreak(element)) {
        finishPage();
        return;
      }

      const clone = element.cloneNode(true);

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

  function createPage(content) {
    const page = document.createElement("div");
    page.className = "page";

    const pageContent = document.createElement("div");
    pageContent.className = "page-content";

    const fit = document.createElement("div");
    fit.className = "page-fit";

    const fitContent = document.createElement("div");
    fitContent.className = "page-fit-content";
    fitContent.innerHTML = content;

    fit.appendChild(fitContent);
    pageContent.appendChild(fit);
    page.appendChild(pageContent);

    return page;
  }

  function fitPage(page) {
    const fit = page.querySelector(".page-fit");
    const content = page.querySelector(".page-fit-content");

    if (!fit || !content) return;

    // Restablecemos la escala antes de medir.
    fit.style.transform = "scale(1)";

    const contentWidth = Math.max(
      content.scrollWidth,
      content.offsetWidth,
      1
    );

    const contentHeight = Math.max(
      content.scrollHeight,
      content.offsetHeight,
      1
    );

    // Escalamos uniformemente para que todo el contenido quepa
    // dentro del área útil de la hoja.
    const scaleX = CONTENT_WIDTH / contentWidth;
    const scaleY = CONTENT_HEIGHT / contentHeight;
    const scale = Math.min(1, scaleX, scaleY);

    fit.style.transform = `scale(${scale})`;
  }

  function renderBook(pages) {
    if (pageFlip) {
      pageFlip.destroy();
      pageFlip = null;
    }

    bookElement.innerHTML = "";

    pages.forEach(content => {
      const page = createPage(content);
      bookElement.appendChild(page);
      fitPage(page);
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

      renderBook(pages);

      status.textContent =
        `Documento cargado correctamente: ${pages.length} páginas detectadas.`;

    } catch (error) {
      console.error(error);

      status.textContent =
        "No se pudo procesar el documento. Revisa la consola.";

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
