
import os
import base64

from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load environment variables
load_dotenv()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024

# Gemini configuration
API_KEY = os.getenv("GEMINI_API_KEY")

client = genai.Client(api_key=API_KEY) if API_KEY else None


@app.route("/")
def home():
    return render_template("landing.html")


@app.route("/demo")
def demo():
    return render_template("demo.html")


@app.route("/describe", methods=["POST"])
def describe_scene():

    if client is None:
        return jsonify({
            "error": "Gemini API key is missing. Check your .env file."
        }), 500

    try:
        data = request.get_json()

        if not data or "image" not in data:
            return jsonify({
                "error": "No image was received."
            }), 400

        # Extract image data
        image_data = data["image"]

        if "," not in image_data:
            return jsonify({
                "error": "Invalid image format."
            }), 400

        header, encoded_image = image_data.split(",", 1)

        mime_type = header.split(";")[0].replace("data:", "")

        if mime_type not in ["image/jpeg", "image/png", "image/webp"]:
            return jsonify({
                "error": "Unsupported image format."
            }), 400

        image_bytes = base64.b64decode(encoded_image, validate=True)

        # Get description preference
        mode = data.get("mode", "normal")

        detail_instructions = {
            "brief": "Give a very short description in 1-2 sentences.",
            "normal": "Give a clear description in 3-4 sentences.",
            "detailed": "Give a detailed description of the scene, objects, their positions, and spatial relationships."
        }

        instruction = detail_instructions.get(
            mode, detail_instructions["normal"]
        )

        # The image is never mirrored, so its left is the user's right when
        # the camera points at them.
        facing_instructions = {
            "user": "The camera points at the user, so anything on the left of the image is on the user's right. Give directions from the user's point of view.",
            "environment": "The camera points away from the user. Give directions from the user's point of view."
        }

        facing_instruction = facing_instructions.get(
            str(data.get("facing")), ""
        )

        prompt = f"""
        You are VisionVoice, an accessibility assistant for visually
        impaired users.

        Analyze the provided image and describe the visible surroundings.

        {instruction}

        {facing_instruction}

        Prioritize:
        - Important objects and furniture.
        - People and their visible activities.
        - Object positions and spatial relationships.
        - Clearly visible obstacles or potential hazards.

        Be factual. Do not guess details that cannot be seen.
        If something is unclear, explicitly communicate uncertainty.

        Use natural, simple language suitable for spoken audio.
        Do not begin with phrases like 'In this image'.
        """

        # Send image and instructions to Gemini
        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=[
                prompt,
                types.Part.from_bytes(
                    data=image_bytes,
                    mime_type=mime_type
                )
            ]
        )

        description = response.text

        if not description:
            raise ValueError("Gemini returned an empty description.")

        return jsonify({
            "description": description
        })

    except Exception as error:
        print("Scene analysis error:", error)

        return jsonify({
            "error": "Unable to analyze the image. Check the Flask terminal for details."
        }), 500


if __name__ == "__main__":

    # Debug mode lets anyone who can reach the page run code on this
    # computer, so it is off unless FLASK_DEBUG=1 is set for development.
    debug = os.getenv("FLASK_DEBUG", "").strip().lower() in ("1", "true")

    app.run(debug=debug)
