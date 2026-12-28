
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


    // Calculate how much of the frame an object occupies
    getFrameCoverage(bbox, frameWidth, frameHeight) {

        const [x, y, width, height] = bbox;

        const objectArea = width * height;

        const frameArea = frameWidth * frameHeight;

        return (objectArea / frameArea) * 100;
    },


    // Process raw object detection results
    processDetections(predictions, frameWidth, frameHeight) {

        if (frameWidth <= 0 || frameHeight <= 0) {
            return [];
        }

        return predictions

            // Ignore low-confidence predictions
            .filter(object =>
                object.score >= this.confidenceThreshold
            )

            // Add spatial information
            .map(object => ({

                label: object.class,

                name: this.getName(object.class),

                confidence: Math.round(object.score * 100),

                bbox: object.bbox,

                direction: this.getDirection(
                    object.bbox,
                    frameWidth
                ),

                coverage: this.getFrameCoverage(
                    object.bbox,
                    frameWidth,
                    frameHeight
                )

            }))

            // Prioritize objects occupying larger frame areas
            .sort((a, b) => b.coverage - a.coverage);

    },


    // Convert spatial results into natural language
    generateSpatialSummary(objects) {

        if (!objects.length) {

            return "No recognizable objects detected.";

        }

        const descriptions = objects.slice(0, 5).map(object => {

            if (object.direction === "Centre") {

                return `${object.name} in the centre of the camera view`;

            }

            return `${object.name} on the ${object.direction.toLowerCase()} of the camera view`;

        });

        return "Detected: " + descriptions.join(", ") + ".";

    }

};
