/* ==========================================
   VISIONVOICE — SECOND DETECTOR, OFF THE PAGE

   Runs D-FINE in a worker, so the beacon, the
   buttons and speech never wait for it.
========================================== */

import { env, AutoModel, Tensor } from "./vendor/transformers.min.js";


// Everything comes from this app. Nothing is fetched from other sites.

const here = path => new URL(path, import.meta.url).href;

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = here("models/");
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = here("vendor/");


const SIZE = 640;

let model = null;

const canvas = new OffscreenCanvas(SIZE, SIZE);

const context = canvas.getContext("2d", { willReadFrequently: true });

const input = new Float32Array(3 * SIZE * SIZE);


async function load() {

    const adapter = await navigator.gpu?.requestAdapter().catch(() => null);

    // The half-size "fp16" file is not used: it found nothing at all with
    // WebGPU on an Intel graphics chip. On the processor the small file is
    // used, because the full one is too slow there.

    const attempts = [
        ...(adapter ? [{ device: "webgpu", dtype: "fp32" }] : []),
        { device: "wasm", dtype: "uint8" }
    ];

    for (const [index, options] of attempts.entries()) {

        try {

            model = await AutoModel.from_pretrained("dfine_s_obj365", options);

            // The first run is slow, so do it now.

            await run();

            return options.device;

        } catch (error) {

            model = null;

            if (index === attempts.length - 1) {
                throw error;
            }

        }

    }

}


async function run() {

    const { logits, pred_boxes: boxes } = await model({
        pixel_values: new Tensor("float32", input, [1, 3, SIZE, SIZE])
    });

    return {
        logits: Float32Array.from(await logits.getData?.() ?? logits.data),
        boxes: Float32Array.from(await boxes.getData?.() ?? boxes.data)
    };

}


async function detect(bitmap) {

    context.drawImage(bitmap, 0, 0, SIZE, SIZE);

    bitmap.close();

    const { data } = context.getImageData(0, 0, SIZE, SIZE);

    const count = SIZE * SIZE;

    for (let i = 0; i < count; i++) {

        input[i] = data[i * 4] / 255;
        input[count + i] = data[i * 4 + 1] / 255;
        input[count * 2 + i] = data[i * 4 + 2] / 255;

    }

    return run();

}


self.addEventListener("message", async ({ data: { id, type, bitmap } }) => {

    try {

        if (type === "load") {

            const device = await load();

            const names = model.config.id2label;

            self.postMessage({ id, result: { device, names: { ...names } } });

        } else {

            const result = await detect(bitmap);

            self.postMessage(
                { id, result },
                [result.logits.buffer, result.boxes.buffer]
            );

        }

    } catch (error) {

        self.postMessage({ id, error: String(error?.message ?? error) });

    }

});
