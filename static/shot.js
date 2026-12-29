
/* ==========================================
   VISIONVOICE — SHARED BY PICTURE FEATURES

   Ask, My things and Money all take a picture,
   send it and say the answer. This is the part
   they have in common.
========================================== */

(() => {

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));


    // One thing at a time, which Stop and a newer task can end. "stopped"
    // is what cancel() says.

    function createTask(stopped, onChange = () => {}) {

        let controller = null;

        function finish() {
            controller = null;
            onChange(false);
        }

        return {

            isBusy() {
                return controller !== null;
            },

            dismiss() {
                controller?.abort();
                finish();
            },

            cancel() {

                if (controller) {
                    this.dismiss();
                    speak(stopped);
                }

            },

            async run(work) {

                window.VisionApp.stopTasks();

                window.VisionLocate.dismiss();

                const request = controller = new AbortController();

                onChange(true);

                try {

                    if (
                        !window.VisionApp.isCameraActive() &&
                        !await window.VisionApp.startCamera()
                    ) {
                        return;
                    }

                    request.signal.throwIfAborted();

                    await work(request.signal);

                } catch (error) {

                    if (!request.signal.aborted) {

                        console.error(error);

                        speak(explain(error));

                    }

                } finally {

                    if (controller === request) {
                        finish();
                    }

                }

            }

        };

    }


    // Waits until nothing is being said, then "pause" more, so that the
    // user has heard what to do and had a moment to do it.

    async function settle(signal, pause = 500) {

        const deadline = Date.now() + 8000;

        while (window.VisionVoice.isBusy() && Date.now() < deadline) {

            await sleep(100);

            signal?.throwIfAborted();

        }

        await sleep(pause);

        signal?.throwIfAborted();

    }


    // The picture as JPEG, never mirrored, no wider than "width".

    function capture(width = 1600, quality = 0.85) {

        const video = document.getElementById("cameraVideo");

        if (!video?.videoWidth) {
            throw new Error("The camera is not ready.");
        }

        const canvas = document.createElement("canvas");

        canvas.width = Math.min(width, video.videoWidth);

        canvas.height = Math.round(
            canvas.width * video.videoHeight / video.videoWidth
        );

        canvas.getContext("2d")
            .drawImage(video, 0, 0, canvas.width, canvas.height);

        return canvas.toDataURL("image/jpeg", quality);

    }


    // A tiny grey copy of the camera view, for telling whether the camera
    // is still looking at the same thing.

    function thumbnail() {

        const canvas = document.createElement("canvas");

        canvas.width = 32;
        canvas.height = 24;

        const context =
            canvas.getContext("2d", { willReadFrequently: true });

        context.drawImage(
            document.getElementById("cameraVideo"), 0, 0, 32, 24
        );

        const { data } = context.getImageData(0, 0, 32, 24);

        return Array.from({ length: 32 * 24 }, (_, i) => data[i * 4 + 1]);

    }


    async function post(route, body, signal) {

        const response = await fetch(route, {

            method: "POST",

            headers: { "Content-Type": "application/json" },

            signal,

            body: JSON.stringify(body)

        }).catch(error => {

            error.isNetworkError = error.name !== "AbortError";

            throw error;

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "The request failed.");
        }

        return result;

    }


    // What went wrong, and what to do about it.

    function explain(error) {

        if (!navigator.onLine || error.isNetworkError) {
            return "I need the internet for that, and there is no " +
                "connection. Finding objects and colours still work.";
        }

        if (/api key is missing/i.test(error.message)) {
            return "That is not set up. Add a Gemini API key to the .env " +
                "file, then restart VisionVoice.";
        }

        return "That did not work. Please try again.";

    }


    window.VisionShot = {

        createTask,

        settle,

        capture,

        thumbnail,

        post,

        explain,

        sleep

    };

})();
