(() => {
  const fileInput = document.getElementById("docx-file");
  const bookElement = document.getElementById("book");
  const heading = document.getElementById("book-heading");
  const instructions = document.getElementById("instructions");
  const previousButton = document.getElementById("previous-button");
  const nextButton = document.getElementById("next-button");
  const counter = document.getElementById("page-counter");
  const fullscreenButton = document.getElementById("fullscreen-button");
  let pageFlip = null;

  const PAGE_WIDTH = 430;
  const PAGE_HEIGHT = 570;
  const PAGE_PADDING = 90;

  function updateControls() {
    if (!pageFlip) return;
    const current = pageFlip.getCurrentPageIndex();
    const total = pageFlip.getPageCount();
    previousButton.disabled = current <= 0;
    nextButton.disabled = current >= total - 1;
    counter.textContent = current === 0 ? "Portada" : `Página ${current} de ${total - 1}`;
  }

  function makePage(inner, number) {
    const page = document.createElement("div");
    page.className = "page";
    const content = document.createElement("div");
    content.className = "page-content";
    content.innerHTML = inner;
    if (number) {
      const n = document.createElement("span");
      n.className = "page-number";
      n.textContent = number;
      content.appendChild(n);
    }
    page.appendChild(content);
    return page;
  }

  function splitIntoPages(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="source">${html}</div>`, "text/html");
    const source = doc.getElementById("source");
    const measure = document.createElement("div");
    Object.assign(measure.style, {
      position: "absolute", left: "-10000px", top: "0", width: `${PAGE_WIDTH - PAGE_PADDING}px`,
      height: "auto", padding: "0", visibility: "hidden", font: "15px/1.58 Georgia, serif"
    });
    document.body.appendChild(measure);

    const pages = [];
    let current = document.createElement("div");
    const availableHeight = PAGE_HEIGHT - PAGE_PADDING;

    function flush() {
      if (current.childNodes.length) {
        pages.push(current.innerHTML);
        current = document.createElement("div");
      }
    }
    function fits(node) {
      measure.innerHTML = current.innerHTML;
      measure.appendChild(node.cloneNode(true));
      return measure.scrollHeight <= availableHeight;
    }

    [...source.children].forEach(original => {
      const node = original.cloneNode(true);
      if (fits(node)) {
        current.appendChild(node);
        return;
      }
      if (current.childNodes.length) flush();

      if (fits(node)) {
        current.appendChild(node);
        return;
      }

      // Divide párrafos demasiado largos por palabras para evitar que desaparezcan.
      if (node.tagName === "P" || node.tagName === "H1" || node.tagName === "H2" || node.tagName === "H3") {
        const words = (node.textContent || "").split(/\s+/).filter(Boolean);
        let chunk = "";
        for (const word of words) {
          const candidate = document.createElement(node.tagName.toLowerCase());
          candidate.textContent = chunk ? `${chunk} ${word}` : word;
          if (chunk) {
            measure.innerHTML = current.innerHTML;
            measure.appendChild(candidate);
            if (measure.scrollHeight > availableHeight) {
              const finished = document.createElement(node.tagName.toLowerCase());
              finished.textContent = chunk;
              current.appendChild(finished);
              flush();
              chunk = word;
              continue;
            }
          }
          chunk = chunk ? `${chunk} ${word}` : word;
        }
        if (chunk) {
          const last = document.createElement(node.tagName.toLowerCase());
          last.textContent = chunk;
          current.appendChild(last);
        }
      } else {
        // Imágenes, tablas y otros bloques se conservan como bloque individual.
        current.appendChild(node);
        flush();
      }
    });
    flush();
    measure.remove();
    return pages.length ? pages : ["<p>El documento no contiene texto visible.</p>"];
  }

  function renderBook(title, html) {
    if (pageFlip) {
      pageFlip.destroy();
      pageFlip = null;
    }
    bookElement.innerHTML = "";

    const cover = document.createElement("div");
    cover.className = "page";
    cover.innerHTML = `<div class="cover-page"><span class="cover-kicker">EDICIÓN DIGITAL</span><h2>${escapeHtml(title)}</h2><p>Libro digital</p></div>`;
    bookElement.appendChild(cover);

    const pages = splitIntoPages(html);
    pages.forEach((pageHtml, index) => bookElement.appendChild(makePage(pageHtml, index + 1)));

    pageFlip = new St.PageFlip(bookElement, {
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      size: "stretch",
      minWidth: 280,
      maxWidth: 860,
      minHeight: 370,
      maxHeight: 1100,
      showCover: true,
      usePortrait: true,
      drawShadow: true,
      flippingTime: 850,
      maxShadowOpacity: 0.35,
      mobileScrollSupport: false,
      autoSize: true
    });
    pageFlip.loadFromHTML(bookElement.querySelectorAll(".page"));
    pageFlip.on("flip", updateControls);
    pageFlip.on("changeState", updateControls);
    heading.textContent = title;
    instructions.textContent = `Libro preparado: ${pages.length} página(s) de contenido más la portada.`;
    updateControls();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  fileInput.addEventListener("change", async event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!window.mammoth || !window.St) {
      instructions.textContent = "No se pudieron cargar las librerías. Revisa tu conexión a Internet y vuelve a intentar.";
      return;
    }
    instructions.textContent = "Leyendo el documento Word…";
    try {
      const buffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
      const title = file.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ");
      renderBook(title, result.value);
      if (result.messages.length) {
        console.info("Avisos de conversión Word:", result.messages);
      }
    } catch (error) {
      console.error(error);
      instructions.textContent = "No se pudo leer el archivo. Asegúrate de que sea un .docx válido (no .doc antiguo).";
    }
  });

  previousButton.addEventListener("click", () => pageFlip && pageFlip.flipPrev());
  nextButton.addEventListener("click", () => pageFlip && pageFlip.flipNext());
  fullscreenButton.addEventListener("click", async () => {
    const target = document.querySelector(".reader");
    if (!document.fullscreenElement) {
      await target.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  });

  document.getElementById("load-drive").addEventListener("click", () => {
    const raw = document.getElementById("drive-url").value.trim();
    if (!raw) return;
    let url;
    try { url = new URL(raw); } catch { instructions.textContent = "La URL de Drive no parece válida."; return; }
    if (!["https:", "http:"].includes(url.protocol) || !/docs\.google\.com|drive\.google\.com/.test(url.hostname)) {
      instructions.textContent = "Usa una URL de Google Docs o Google Drive.";
      return;
    }
    if (url.hostname === "docs.google.com" && !url.searchParams.has("embedded")) {
      url.searchParams.set("embedded", "true");
    }
    const frame = document.getElementById("drive-frame");
    frame.src = url.toString();
    frame.style.display = "block";
  });
})();
