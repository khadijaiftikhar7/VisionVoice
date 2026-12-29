
/* ==========================================
   VISIONVOICE — SPATIAL AWARENESS ENGINE
========================================== */

window.VisionSpatial = {

    confidenceThreshold: 0.60,

    // The name people use, such as "phone" for "cell phone". The landing
    // page runs this file without the object list.
    getName(label) {

        return window.VisionObjects?.displayName(label) ?? label;

    },


    // Calculate an object's horizontal position
    getDirection(bbox, frameWidth) {

        const [x, y, width, height] = bbox;

        const centerX = x + width / 2;

        const relativePosition = centerX / frameWidth;

        if (relativePosition < 1 / 3) {
            return "Left";
        }

        if (relativePosition > 2 / 3) {
            return "Right";
        }

        return "Centre";
    },


    // Calculate an object's vertical position
    getVertical(bbox, frameHeight) {

        const [x, y, width, height] = bbox;

        const centerY = y + height / 2;

        const relativePosition = centerY / frameHeight;

        if (relativePosition < 1 / 3) {
            return "Upper";
        }

        if (relativePosition > 2 / 3) {
            return "Lower";
        }

        return "Middle";
    },


    // Turn both positions into the words that are spoken
    describePosition(horizontal, vertical) {

        if (horizontal === "Centre") {

            return {
                Upper: "centre, near the top",
                Lower: "centre, near the bottom"
            }[vertical] || "centre";

        }

        const side = horizontal.toLowerCase();

        return vertical === "Upper" || vertical === "Lower"
            ? `${vertical.toLowerCase()} ${side}`
            : side;

    },


    // Distance from the middle of the frame, from -1 to 1.
    // Right and up are positive.
    getOffsets(bbox, frameWidth, frameHeight) {

        const [x, y, width, height] = bbox;

        const limit = value => Math.max(-1, Math.min(1, value));

        return {

            offsetX: limit((x + width / 2) / frameWidth * 2 - 1),

            offsetY: limit(1 - (y + height / 2) / frameHeight * 2)

        };

    },


    // How far past a boundary an object must go to change zone, as a
    // part of the frame. It stops flicker at the edges.
    zoneMargin: 0.05,


    // Keep the current zone until the object has clearly left it. The
    // caller remembers the current zone; nothing is stored here.
    settleZone(offset, current, next) {

        const thirds = {
            Left: 0, Centre: 1, Right: 2,
            Lower: 0, Middle: 1, Upper: 2
        };

        if (!(current in thirds)) {
            return next;
        }

        const place = (offset + 1) / 2;

        const start = thirds[current] / 3 - this.zoneMargin;
        const end = (thirds[current] + 1) / 3 + this.zoneMargin;

        return place >= start && place <= end ? current : next;

    },


    // Calculate how much of the frame an object occupies
    getFrameCoverage(bbox, frameWidth, frameHeight) {

        const [x, y, width, height] = bbox;

        const objectArea = width * height;

        const frameArea = frameWidth * frameHeight;

        return (objectArea / frameArea) * 100;
    },


    // A side of the picture as the user sees it. For something that has no
    // box, such as text that runs out of the picture.
    turnSide(side, mirrored) {

        return mirrored
            ? { left: "right", right: "left" }[side] ?? side
            : side;

    },


    // A point of the picture as the user sees it, such as a fingertip.
    turnPoint({ x, y }, frameWidth, mirrored) {

        return { x: mirrored ? frameWidth - x : x, y };

    },


    // Gemini gives [ymin, xmin, ymax, xmax] from 0 to 1000, with y first.
    // This turns it into a detection for processDetections().
    fromGeminiBox([ymin, xmin, ymax, xmax], name, frameWidth, frameHeight) {

        return {
            class: name,
            score: 1,
            bbox: [
                xmin / 1000 * frameWidth,
                ymin / 1000 * frameHeight,
                (xmax - xmin) / 1000 * frameWidth,
                (ymax - ymin) / 1000 * frameHeight
            ]
        };

    },


    // Process raw object detection results.
    // "mirrored" is for a camera that points at the user. Left and right
    // are swapped here and nowhere else, so everything that uses the
    // result agrees, including the box. "threshold" is for a detector that
    // scores differently.
    processDetections(
        predictions,
        frameWidth,
        frameHeight,
        { mirrored = false, threshold = this.confidenceThreshold } = {}
    ) {

        if (frameWidth <= 0 || frameHeight <= 0) {
            return [];
        }

        return predictions

            // Ignore low-confidence predictions
            .filter(object =>
                object.score >= threshold
            )

            // Add spatial information
            .map(object => {

                const [x, y, width, height] = object.bbox;

                const bbox = mirrored
                    ? [frameWidth - x - width, y, width, height]
                    : object.bbox;

                const direction = this.getDirection(bbox, frameWidth);

                const vertical = this.getVertical(bbox, frameHeight);

                return {

                    label: object.class,

                    name: this.getName(object.class),

                    confidence: Math.round(object.score * 100),

                    bbox,

                    direction,

                    vertical,

                    position: this.describePosition(direction, vertical),

                    ...this.getOffsets(bbox, frameWidth, frameHeight),

                    coverage: this.getFrameCoverage(
                        bbox,
                        frameWidth,
                        frameHeight
                    )

                };

            })

            // Prioritize objects occupying larger frame areas
            .sort((a, b) => b.coverage - a.coverage);

    },


    // Convert spatial results into natural language
    generateSpatialSummary(objects) {

        if (!objects.length) {

            return "No recognizable objects detected.";

        }

        const descriptions = objects.slice(0, 5).map(object => {

            // "in the centre", "on the left" or "at the upper left"

            const preposition =
                object.direction === "Centre" ? "in"
                : object.vertical === "Middle" ? "on"
                : "at";

            return `${object.name} ${preposition} the ${object.position} of the camera view`;

        });

        return "Detected: " + descriptions.join(", ") + ".";

    }

};
