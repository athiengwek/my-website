import justifiedLayout from "./justified-layout.js";
import * as params from "@params";

const gallery = document.getElementById("gallery");

if (gallery) {
    const items = Array.from(gallery.querySelectorAll(".gallery-item"));
    let containerWidth = 0;

    // Obtain dimensions for images that don't have them in the HTML.
    // This works for remote R2 images without requiring CORS access.
    async function getImageDimensions(item) {
        const img = item.querySelector("img");

        const width = Number(img.getAttribute("width"));
        const height = Number(img.getAttribute("height"));

        if (width > 0 && height > 0) return;

        const src = img.dataset.src || img.currentSrc || img.src;

        if (!src) return;

        await new Promise((resolve) => {
            const probe = new Image();

            probe.onload = () => {
                const width = probe.naturalWidth;
                const height = probe.naturalHeight;

                img.setAttribute("width", width);
                img.setAttribute("height", height);

                item.setAttribute("data-pswp-width", width);
                item.setAttribute("data-pswp-height", height);

                resolve();
            };

            probe.onerror = resolve;
            probe.src = src;
        });
    }

    function updateGallery() {
        const width = gallery.getBoundingClientRect().width;

        if (!width || containerWidth === width) return;
        containerWidth = width;

        const aspectRatios = items.map((item) => {
            const img = item.querySelector("img");
            const width = Number(img.getAttribute("width"));
            const height = Number(img.getAttribute("height"));

            img.style.width = "100%";
            img.style.height = "auto";

            return width > 0 && height > 0 ? width / height : 1;
        });

        const layout = justifiedLayout(aspectRatios, {
            rowWidth: width,
            spacing: Number.isInteger(params.boxSpacing)
                ? params.boxSpacing
                : 8,
            rowHeight: params.targetRowHeight || 288,
            heightTolerance: Number.isInteger(params.targetRowHeightTolerance)
                ? params.targetRowHeightTolerance
                : 0.25,
        });

        items.forEach((item, i) => {
            const { width, height, top, left } = layout.boxes[i];

            item.style.position = "absolute";
            item.style.width = width + "px";
            item.style.height = height + "px";
            item.style.top = top + "px";
            item.style.left = left + "px";
            item.style.overflow = "hidden";
        });

        gallery.style.position = "relative";
        gallery.style.height = layout.containerHeight + "px";
        gallery.style.visibility = "";
    }

    window.addEventListener("resize", updateGallery);
    window.addEventListener("orientationchange", updateGallery);

    Promise.all(items.map(getImageDimensions)).then(() => {
        updateGallery();
        updateGallery();
    });
}
