(function () {
    const library = {
        name: "r2",

        init({ handleInsert }) {
            let overlay;

            function close() {
                overlay?.remove();
                overlay = null;
            }

            async function request(url, options = {}) {
                const response = await fetch(url, {
                    credentials: "same-origin",
                    ...options,
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error || `Request failed: ${response.status}`,
                    );
                }

                return data;
            }

            async function loadFiles(container) {
                container.replaceChildren();

                const status = document.createElement("p");
                status.textContent = "Loading media…";
                container.append(status);

                try {
                    const data = await request("/api/media");
                    container.replaceChildren();

                    if (!data.files.length) {
                        container.textContent = "No media files found.";
                        return;
                    }

                    const grid = document.createElement("div");
                    grid.style.cssText =
                        "display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px";

                    data.files.forEach((file) => {
                        const card = document.createElement("div");
                        card.style.cssText =
                            "border:1px solid #ccc;padding:8px;min-width:0";

                        const selectButton = document.createElement("button");
                        selectButton.type = "button";
                        selectButton.style.cssText =
                            "border:0;padding:0;background:white;cursor:pointer;width:100%";

                        const image = document.createElement("img");
                        image.src = file.url;
                        image.alt = file.name;
                        image.style.cssText =
                            "width:100%;height:110px;object-fit:contain";

                        const name = document.createElement("div");
                        name.textContent = file.name;
                        name.style.cssText =
                            "font-size:12px;overflow-wrap:anywhere;margin-top:6px";

                        selectButton.append(image, name);

                        selectButton.addEventListener("click", () => {
                            handleInsert(file.url);
                            close();
                        });

                        const deleteButton = document.createElement("button");
                        deleteButton.type = "button";
                        deleteButton.textContent = "Delete";
                        deleteButton.style.cssText =
                            "margin-top:8px;width:100%;cursor:pointer";

                        deleteButton.addEventListener("click", async () => {
                            if (
                                !window.confirm(
                                    `Delete "${file.name}" permanently?`,
                                )
                            ) {
                                return;
                            }

                            deleteButton.disabled = true;
                            deleteButton.textContent = "Deleting…";

                            try {
                                await request("/api/media", {
                                    method: "DELETE",
                                    headers: {
                                        "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({ key: file.key }),
                                });

                                card.remove();
                            } catch (error) {
                                deleteButton.disabled = false;
                                deleteButton.textContent = "Delete";
                                window.alert(
                                    `Could not delete image: ${error.message}`,
                                );
                            }
                        });

                        card.append(selectButton, deleteButton);
                        grid.append(card);
                    });

                    container.append(grid);
                } catch (error) {
                    container.textContent = `Could not load media: ${error.message}`;
                }
            }

            function show() {
                close();

                overlay = document.createElement("div");
                overlay.style.cssText = `
          position:fixed;inset:0;z-index:99999;
          background:rgba(0,0,0,.65);
          display:flex;align-items:center;justify-content:center;
          padding:24px;
        `;

                const panel = document.createElement("div");
                panel.style.cssText = `
          background:white;color:#222;width:100%;max-width:850px;
          max-height:85vh;overflow:auto;padding:24px;border-radius:8px;
        `;

                const heading = document.createElement("h2");
                heading.textContent = "R2 Media Library";

                const closeButton = document.createElement("button");
                closeButton.type = "button";
                closeButton.textContent = "Close";
                closeButton.addEventListener("click", close);

                const upload = document.createElement("input");
                upload.type = "file";
                upload.accept =
                    "image/jpeg,image/png,image/webp,image/avif,image/gif";
                upload.style.margin = "16px 0";

                const status = document.createElement("p");
                const container = document.createElement("div");

                upload.addEventListener("change", async () => {
                    const file = upload.files?.[0];
                    if (!file) return;

                    status.textContent = "Uploading…";

                    try {
                        const formData = new FormData();
                        formData.append("file", file);

                        const data = await request("/api/upload", {
                            method: "POST",
                            body: formData,
                        });

                        status.textContent = "Upload successful.";
                        handleInsert(data.url);
                        close();
                    } catch (error) {
                        status.textContent = `Upload failed: ${error.message}`;
                    }
                });

                panel.append(heading, closeButton, upload, status, container);
                overlay.append(panel);
                document.body.append(overlay);

                loadFiles(container);
            }

            return {
                show,
                hide: close,
                enableStandalone: () => true,
            };
        },
    };

    CMS.registerMediaLibrary(library);
})();
