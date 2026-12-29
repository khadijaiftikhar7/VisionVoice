
/* ==========================================
   VISIONVOICE — DEPTH TRIAL, DEVELOPMENT ONLY

   Compares distances from object sizes with a depth model.
   The main app never loads this file or the model.
========================================== */

import { env, AutoModel, Tensor } from "./vendor/transformers.min.js";


const here = path => new URL(path, import.meta.url).href;

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = here("models/");
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = here("vendor/");


const PICTURES = 10;

// The sizes the depth model takes are multiples of 14.
const SIZE = 518;

const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];

// Depths closer than this part of each other count as "not sure".
const DEPTH_MARGIN = 0.05;

const { estimate, getBand, compare } = window.VisionDistance.rules;

const find = id => document.getElementById(id);

const video = find("cameraVideo");

const canvas = new OffscreenCanvas(SIZE, SIZE);

const context = canvas.getContext("2d", { willReadFrequently: true });

let detector = null;
let depthModel = null;

const rows = [];


function setStatus(text) {

    find("status").textContent = text;

}


function middle(values) {

    return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

}


// ======================================
// START
// ======================================

find("startBtn").addEventListener("click", async () => {

    find("startBtn").disabled = true;

    try {

        setStatus("Starting the camera.");

        video.srcObject = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } }
        });

        setStatus("Loading both models. This takes a few seconds.");

        await window.tf.ready();

        detector = await window.cocoSsd.load({
            base: "lite_mobilenet_v2",
            modelUrl: here("models/ssdlite_mobilenet_v2/model.json")
        });

        const adapter = await navigator.gpu?.requestAdapter();

        const device = adapter ? "webgpu" : "wasm";

        depthModel = await AutoModel.from_pretrained(
            "depth_anything_v2_small",
            { device, dtype: "q4f16" }
        );

        // The first runs are slow and would spoil the times.

        await measureDepth();
        await measureDepth();
        await detect();

        setStatus(`Ready. The depth model runs on ${device}.`);

        find("startBtn").hidden = true;
        find("trial").hidden = false;

    } catch (error) {

        console.error("Depth trial error:", error);

        setStatus(
            "It could not start. Is the depth model in " +
            "static/models/depth_anything_v2_small/onnx/? See the README."
        );

        find("startBtn").disabled = false;

    }

});


// ======================================
// THE TWO METHODS
// ======================================

async function detect() {

    const predictions = await detector.detect(video, 15, 0.5);

    return predictions.map(({ class: label, bbox }) => ({ label, bbox }));

}


// One number for each pixel. Larger is nearer. The numbers can't be
// compared with those of another picture.

async function measureDepth() {

    context.drawImage(video, 0, 0, SIZE, SIZE);

    const { data } = context.getImageData(0, 0, SIZE, SIZE);

    const count = SIZE * SIZE;

    const input = new Float32Array(3 * count);

    for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) {
            input[c * count + i] =
                (data[i * 4 + c] / 255 - MEAN[c]) / SPREAD[c];
        }
    }

    const { predicted_depth: depth } = await depthModel({
        pixel_values: new Tensor("float32", input, [1, 3, SIZE, SIZE])
    });

    return Float32Array.from(await depth.getData?.() ?? depth.data);

}


// The middle depth inside the central half of a box, away from what is
// behind the object.

function readDepth(depth, [x, y, width, height]) {

    const values = [];

    for (let row = 0; row < 12; row++) {

        for (let column = 0; column < 12; column++) {

            const across = x + width * (0.25 + column / 24);
            const down = y + height * (0.25 + row / 24);

            values.push(depth[
                Math.floor(down / video.videoHeight * SIZE) * SIZE +
                Math.floor(across / video.videoWidth * SIZE)
            ]);

        }

    }

    return middle(values.filter(Number.isFinite));

}


// ======================================
// MEASURE
// ======================================

const names = window.VisionObjects.categories
    .flatMap(category => category.objects)
    .filter(({ label }) =>
        window.VisionObjects.getSize(label) &&
        !window.VisionObjects.needsSecond([label])
    );

const fill = (select, chosen, empty) => {

    if (empty) {
        select.add(new Option("None", ""));
    }

    names.forEach(({ label, name }) =>
        select.add(new Option(name, label, false, label === chosen))
    );

};

fill(find("firstObject"), "bottle", false);
fill(find("secondObject"), null, true);


find("trial").addEventListener("submit", async event => {

    event.preventDefault();

    const first = {
        label: find("firstObject").value,
        distance: Number(find("firstDistance").value)
    };

    const second = {
        label: find("secondObject").value,
        distance: Number(find("secondDistance").value)
    };

    const pair = !!second.label;

    if (pair && (
        first.label === second.label || first.distance === second.distance
    )) {

        setStatus("Choose two different objects at two different distances.");

        return;

    }

    find("measureBtn").disabled = true;

    const total = {
        seen: 0, band: 0, sizeOrder: 0, sizeUnsure: 0,
        depthOrder: 0, depthUnsure: 0
    };

    const distances = [];
    const detectTimes = [];
    const depthTimes = [];

    const nearer = first.distance < second.distance ? "first" : "second";

    for (let picture = 1; picture <= PICTURES; picture++) {

        setStatus(`Picture ${picture} of ${PICTURES}. Keep everything still.`);

        let start = performance.now();

        const objects = await detect();

        detectTimes.push(performance.now() - start);

        start = performance.now();

        const depth = await measureDepth();

        depthTimes.push(performance.now() - start);

        const seen = [first, second].map(({ label }) =>
            objects.find(object => object.label === label)
        );

        if (!seen[0] || (pair && !seen[1])) {
            continue;
        }

        total.seen++;

        const sizes = seen.map(object => object && estimate(
            object, video.videoWidth, video.videoHeight,
            window.VisionDistance.getFocal()
        ));

        if (sizes[0]) {

            distances.push(sizes[0].distance);

            if (getBand(sizes[0].distance) === getBand(first.distance)) {
                total.band++;
            }

        }

        if (pair) {

            const bySize = sizes[0] && sizes[1] && compare(...sizes);

            total.sizeOrder += bySize === nearer;
            total.sizeUnsure += !bySize;

            const [a, b] = seen.map(({ bbox }) => readDepth(depth, bbox));

            const unsure =
                Math.abs(a - b) < Math.max(a, b) * DEPTH_MARGIN;

            total.depthUnsure += unsure;
            total.depthOrder +=
                !unsure && (a > b ? "first" : "second") === nearer;

        }

    }

    const describe = ({ label, distance }) =>
        `${window.VisionObjects.displayName(label)} at ${distance / 100} m`;

    const score = (right, unsure = 0) =>
        `${right} of ${total.seen}${unsure ? `, not sure ${unsure}` : ""}`;

    const time = values => `${Math.round(middle(values))} ms`;

    addRow([
        pair ? `${describe(first)}, ${describe(second)}` : describe(first),
        `${total.seen} of ${PICTURES}`,
        score(total.band),
        distances.length ? `${Math.round(middle(distances))} cm` : "none",
        pair ? score(total.sizeOrder, total.sizeUnsure) : "one object",
        pair ? score(total.depthOrder, total.depthUnsure) : "one object",
        time(detectTimes),
        time(depthTimes)
    ]);

    setStatus("Done. The result is in the table.");

    find("measureBtn").disabled = false;

});


function addRow(cells) {

    rows.push(cells);

    const row = find("results").tBodies[0].insertRow();

    cells.forEach(text => {
        row.insertCell().textContent = text;
    });

    find("copyBtn").disabled = false;

}


find("copyBtn").addEventListener("click", async () => {

    const headings = [...find("results").tHead.rows[0].cells]
        .map(cell => cell.textContent);

    const lines = [headings, headings.map(() => "---"), ...rows]
        .map(cells => `| ${cells.join(" | ")} |`);

    await navigator.clipboard.writeText(lines.join("\n"));

    setStatus("Copied.");

});
