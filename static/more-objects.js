
/* ==========================================
   VISIONVOICE — SECOND OBJECT DETECTOR

   Knows the objects the first detector does not,
   such as keys and glasses. Loaded on first use.
========================================== */

(() => {

    // Its scores run lower than the first detector's. On 315 labelled
    // photos this gave 2 false alarms in 150 chances.

    const THRESHOLD = 0.35;

    // Two boxes for one label that overlap this much are the same thing.
    const SAME_THING = 0.6;


    function overlap([ax, ay, aw, ah], [bx, by, bw, bh]) {

        const width = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
        const height = Math.min(ay + ah, by + bh) - Math.max(ay, by);

        if (width <= 0 || height <= 0) {
            return 0;
        }

        const shared = width * height;

        return shared / (aw * ah + bw * bh - shared);

    }


    // Turns the model's raw numbers into the first detector's format:
    // [{ class, score, bbox: [x, y, width, height] }]. "names" is the
    // model's own list. Its number 0 is "None", so counting from any other
    // list would be one out.

    function decode({ logits, boxes }, names, width, height) {

        const total = Object.keys(names).length;

        const wanted = Object.entries(names)
            .map(([index, name]) => [
                Number(index), window.VisionObjects.fromSecond(name)
            ])
            .filter(([, label]) => label);

        const found = [];

        for (let box = 0; box < boxes.length / 4; box++) {

            let best = -Infinity;
            let bestLabel = null;

            for (const [index, label] of wanted) {

                const value = logits[box * total + index];

                if (value > best) {
                    best = value;
                    bestLabel = label;
                }

            }

            const score = 1 / (1 + Math.exp(-best));

            if (score < THRESHOLD) {
                continue;
            }

            // Boxes come as centre and size, from 0 to 1.

            const [x, y, w, h] = boxes.slice(box * 4, box * 4 + 4);

            const left = Math.max(0, x - w / 2) * width;
            const top = Math.max(0, y - h / 2) * height;

            found.push({
                class: bestLabel,
                score,
                bbox: [
                    left,
                    top,
                    Math.min(1, x + w / 2) * width - left,
                    Math.min(1, y + h / 2) * height - top
                ]
            });

        }

        found.sort((a, b) => b.score - a.score);

        return found.filter((item, index) =>
            !found.slice(0, index).some(better =>
                better.class === item.class &&
                overlap(better.bbox, item.bbox) > SAME_THING
            )
        );

    }


    // ======================================
    // THE WORKER
    // ======================================

    const workerUrl = document.currentScript?.dataset.worker;

    let worker = null;
    let loading = null;

    // { device, names } once it is ready.
    let details = null;

    let nextId = 0;

    const requests = new Map();


    function ask(message, transfer = []) {

        return new Promise((resolve, reject) => {

            const id = ++nextId;

            requests.set(id, { resolve, reject });

            worker.postMessage({ id, ...message }, transfer);

        });

    }


    function failAll(message) {

        requests.forEach(({ reject }) => reject(new Error(message)));

        requests.clear();

        worker?.terminate();

        worker = null;
        loading = null;
        details = null;

    }


    // Resolves to true when it can be used. A failure can be tried again.

    async function load() {

        if (details) {
            return true;
        }

        loading ??= (async () => {

            worker = new Worker(workerUrl, { type: "module" });

            worker.addEventListener("message", ({ data }) => {

                const request = requests.get(data.id);

                requests.delete(data.id);

                if (data.error) {
                    request?.reject(new Error(data.error));
                } else {
                    request?.resolve(data.result);
                }

            });

            worker.addEventListener("error", event => {

                failAll(event.message || "The worker failed.");

            });

            details = await ask({ type: "load" });

            console.log("Second detector ready:", details.device);

        })();

        try {

            await loading;

            return true;

        } catch (error) {

            console.error("Second detector error:", error);

            failAll("The second detector could not load.");

            return false;

        }

    }


    async function detect(video) {

        const { videoWidth, videoHeight } = video;

        // The model's own size, so a large picture costs nothing extra.

        const bitmap = await createImageBitmap(video, {
            resizeWidth: 640,
            resizeHeight: 640
        });

        const raw = await ask({ type: "detect", bitmap }, [bitmap]);

        return decode(raw, details.names, videoWidth, videoHeight);

    }


    window.VisionMoreObjects = {

        threshold: THRESHOLD,

        decode,

        load,

        detect,

        isReady() {
            return !!details;
        },

        // "webgpu" or "wasm", for the speed readout.

        getDevice() {
            return details?.device ?? null;
        }

    };

})();
