# VisionVoice

An AR-enhanced multimodal assistive application for visually impaired users featuring real-time object detection, spatial awareness, voice interaction and AI-powered scene descriptions.

VisionVoice is a Human-Computer Interaction course project. It is not a mobility aid and cannot tell anyone whether a path is safe.

## Run it

```
pip install -r requirements.txt
python app.py
```

Then open http://127.0.0.1:5000 in Chrome or Edge.

Scene descriptions need a Gemini API key. Put `GEMINI_API_KEY=your-key` in a file called `.env`. Everything else works without one.

Set `FLASK_DEBUG=1` during development. The demo page then also shows the detection speed and the camera coach's readings.

## Test it

```
node tests/run.js
```

There is nothing to install or build for the tests.

## What it does

- **Finds objects.** It looks for 47 kinds of everyday object, says where each one is, and can lead you to it with an audio beacon. Detection runs in the browser.
- **Describes the scene.** One camera image is sent to Google Gemini, only when asked.
- **Coaches the camera.** It says when the picture is too dark, too bright, covered, moving or blurred, and which way to move when something is cut off. This runs in the browser and sends nothing.

### Camera coach

After the camera starts, the coach says what it can see or what is wrong. It gives at most three tips, then stays quiet once the picture is good. Describe waits up to about eight seconds for a usable picture before it takes one.

Ask at any time with "Check my camera", "Is the picture okay?" or "Am I in the frame?".

The advice depends on the **Camera direction** setting. If the camera points away, it says which way to move the camera. If it points at you, it says which way to move yourself or the object.

The light and blur limits are at the top of `static/coach.js`. They are estimates and have not been tuned on many cameras.

## Settings

All settings are kept in the browser.

| Setting | Choices |
|---|---|
| Appearance | Light, Dark, High contrast |
| Text size | Standard, Large, Extra large |
| Spoken feedback | VisionVoice voice, My screen reader |
| Finder guidance | Voice only, Beacon only, Voice and beacon |
| Beacon volume | 10% to 100% |
| Camera direction | Pointing away from me, Pointing at me |
| Camera tips | On, Off |

## Licences

VisionVoice's own code is under the licence in `LICENSE`. These files come from others:

| Files | From | Licence |
|---|---|---|
| `static/vendor/tf.min.js` | TensorFlow.js | Apache 2.0 |
| `static/vendor/coco-ssd.min.js` | TensorFlow.js models | Apache 2.0 |
| `static/models/ssdlite_mobilenet_v2/` | TensorFlow.js models | Apache 2.0 |
| `static/fonts/` | Archivo, Atkinson Hyperlegible Next and Mono, Doto | SIL Open Font License |

The licence texts are in `static/vendor/` and `static/fonts/`.
