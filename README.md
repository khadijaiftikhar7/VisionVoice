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

The Gemini features use `gemini-3.5-flash-lite` first, with fallbacks. Set `GEMINI_MODEL` in `.env` to try another first.

## Not yet tried on real things

Questions, your own things, money, Urdu and aiming were tested with drawn pictures and a simulated microphone. Before relying on them, try real banknotes of every value, real belongings that look alike, Urdu speech from several people, and real letters and boxes.

## Test it

```
node tests/run.js
```

```
python -m unittest tests/test_app.py
```

The first command tests the page's logic and needs only Node. The second tests the server with a pretend Gemini, so it sends nothing.

## What it does

- **Finds objects.** It looks for 113 kinds of everyday object, says where each one is, and can lead you to it with an audio beacon. Detection runs in the browser.
- **Uses landmarks.** The first time it finds something, it adds what is nearby: "Right of the laptop." People and pets are never landmarks.
- **Remembers where things were.** While AR is on, it notes when each kind of object was last seen and what was next to it. Ask "Where did I last see my phone?" It keeps names and times in this browser tab for up to 12 hours, and never pictures. "Forget what you saw" clears them.
- **Gives rough distances.** "Within reach", "about a metre away", "a few steps away" or "far away", never a number. It answers "How far is my bottle?", "What is closest?" and "Which is closer, the bottle or the cup?". It never says that a path is clear.
- **Guides your hand.** "Guide my hand to the bottle" leads one hand to the object with words and the beacon, while the camera stays still. It can't tell when the hand touches something. It refuses for knives, scissors, ovens, stoves, toasters, microwaves, kettles and power outlets.
- **Asks about other things.** For something it does not know, such as a charger, it can send one picture to Google Gemini. It asks first, unless you change that in Settings.
- **Reads text aloud.** One picture is sent to Google Gemini, only when asked. It reads English, says which parts are unclear, and says when a date could be read two ways. Pictures and text are not stored.
- **Tells items apart.** Hold up two socks and say "Compare" or "Which is which?" One picture goes to Google Gemini, which says what is on your left and right and whether they match. Without Gemini, a rougher check runs in the browser. "What colour is this?" runs in the browser and sends nothing.
- **Works without sight.** The first press starts the camera and voice. No wake phrase is needed until you say "go to sleep". Large buttons have keys: Space talk, R read, C compare, K colour, D describe, F find, Escape stop. Short tones and vibration show that it is listening or working.
- **Answers your questions.** Say "Ask" and a question, press A, or type it. Follow-up questions use the same picture until the view changes. Its job is the things no fixed command covers, such as "What is the total on this bill?".
- **Knows your own things.** "Remember this as my wallet" takes three small pictures and reads back what it saw. Later, "Find my wallet" looks for that exact one, and "Is this my wallet?" checks what you hold. "Forget my wallet" removes it. The pictures stay in this browser, and are sent to Gemini only to learn, find or check.
- **Reads Pakistani money.** "Money" says which rupee notes you hold, "Add" counts them and "Total" says the sum. Two readings must agree before a value is spoken, and each reading is counted once. It cannot tell whether a note is genuine.
- **Speaks Urdu.** "Speak Urdu" or the button at the top switches. Commands are heard in Urdu (پڑھو، پیسے، سوال، مدد) and replies are translated. Speaking Urdu needs a browser with an Urdu voice, such as Microsoft Edge or Chrome on Android; elsewhere it keeps speaking English and says so.
- **Aims the camera for you.** When reading, it says which way to move until the writing is whole and still, then takes the picture itself. It gives up after 14 seconds and takes it anyway. "Take it now" skips. This runs in the browser.
- **Guides you to an object.** "Find my phone" gives spoken orders such as "Go left" or "It's on your right", repeated until it is straight ahead. The browser's own detector answers at once; whenever it sees nothing, Gemini looks at a picture every couple of seconds. It can be turned off in Settings. The search ends by itself once the object has been straight ahead for a while, or after 45 seconds without seeing it.
- **Describes the scene.** One camera image is sent to Google Gemini, only when asked.
- **Coaches the camera.** It says when the picture is too dark, too bright, covered, moving or blurred, and which way to move when something is cut off. This runs in the browser and sends nothing.

### Camera coach

After the camera starts, the coach says what it can see or what is wrong. It gives at most three tips, then stays quiet once the picture is good. Describe waits up to about eight seconds for a usable picture before it takes one.

Ask at any time with "Check my camera", "Is the picture okay?" or "Am I in the frame?".

The advice depends on the **Camera direction** setting. If the camera points away, it says which way to move the camera. If it points at you, it says which way to move yourself or the object.

The light and blur limits are at the top of `static/coach.js`. They are estimates and have not been tuned on many cameras.

### Rough distances

A distance is worked out from an object's usual size and how large it looks. The sizes are in `static/objects.js`. Objects that come in very different sizes, such as a TV or a bag, get no distance, and neither does anything cut off by the edge of the picture.

The app assumes that the camera sees 70 degrees across. To set it for your own camera, run with `FLASK_DEBUG=1`, put a bottle or a cup one metre away, type its real height under the camera and press Calibrate.

**Depth trial, for development only.** With `FLASK_DEBUG=1`, `/depth-trial` compares these distances with Depth Anything V2 Small (Apache 2.0) and fills in a table. The main app does not use that model. It is 19 MB and is not in Git. Download two files from [onnx-community/depth-anything-v2-small](https://huggingface.co/onnx-community/depth-anything-v2-small):

- `config.json` to `static/models/depth_anything_v2_small/`
- `onnx/model_q4f16.onnx` to `static/models/depth_anything_v2_small/onnx/`

On a laptop with Intel graphics the depth model took about 195 ms for each picture with WebGPU. On the processor alone it takes seconds.

### Hand guidance

`static/hand.js` uses MediaPipe Hands (lite) through TensorFlow.js. It loads the first time it is used, about 4 MB. The hand model and the object detector take turns.

Measured on a laptop with Intel graphics: 32 ms for a hand, 28 ms for objects, and about 6 to 7 updates a second in the app.

A hand hides the object it reaches for. In 630 pictures made by pasting two real hands over 45 objects, the object was still detected in 73% with the hand 6 cm from its middle, 56% at 3 cm and 17% with the hand over it. So the app remembers a hidden object for two seconds, if the hand is near and the camera has not moved. This has not been measured with a real hand in front of a camera.

### Matching

`static/colours.js` separates each item from what is behind it, finds up to three main colours and looks for stripes or a pattern. Colours are compared with CIEDE2000. Saying "match" about two different things is the worst mistake, so five pictures in a row must agree, and anything doubtful is "not sure". Black, navy and dark brown are never judged in poor light.

**The limits have not been tuned on real pairs held up to a camera.** A rough check used 42 pieces of clothing cut from photos. None of 420 comparisons of different pieces was called a match. The same piece, moved a little, was called a match less than half the time and mostly "not sure" otherwise.

To tune them, run with `FLASK_DEBUG=1` and open `/match-trial`. It saves pictures in `match-pictures/`, which Git ignores, and shows every answer in a table. Take about ten real pairs and ten near misses, each in bright and dim light. The limits are at the top of `static/colours.js`.

### Two object detectors

47 objects are found by COCO-SSD, which is fast. The other 66, such as keys, glasses and shoes, need D-FINE Small trained on Objects365. It loads the first time someone looks for one of them. Only one detector runs at a time.

These were measured on 315 labelled photos from LVIS, most of them cluttered, on a laptop with Intel graphics:

| | With WebGPU | Without |
|---|---|---|
| File used | `model.onnx`, 42 MB | `model_uint8.onnx`, 11 MB |
| Time for each picture | about 315 ms | 330 to 520 ms |
| Objects found | 352 of 555 | 302 of 555 |
| False alarms | 2 of 150 | 3 of 150 |
| Keys, wallets, glasses found | 7 of 16, 10 of 19, 25 of 27 | 4 of 16, 8 of 19, 24 of 27 |

The half-precision files (`fp16`, `q4f16`) are not used. They found nothing with WebGPU on that laptop.

The server sends two headers (`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy`) so that browsers without WebGPU may use several processor cores. A page that loads files from other sites will not work unless those sites allow it.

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
| Camera view | Level, Looking down |
| Camera tips | On, Off |
| Ask Gemini about other objects | Ask me each time, Always, Never |

## Licences

VisionVoice's own code is under the licence in `LICENSE`. These files come from others:

| Files | From | Licence |
|---|---|---|
| `static/vendor/tf.min.js` | TensorFlow.js | Apache 2.0 |
| `static/vendor/coco-ssd.min.js` | TensorFlow.js models | Apache 2.0 |
| `static/models/ssdlite_mobilenet_v2/` | TensorFlow.js models | Apache 2.0 |
| `static/vendor/hand-pose-detection.min.js` | TensorFlow.js models | Apache 2.0 |
| `static/models/hand_detector_lite/`, `static/models/hand_landmark_lite/` | MediaPipe Hands by Google | Apache 2.0 |
| `static/vendor/transformers.min.js` | Transformers.js | Apache 2.0 |
| `static/vendor/ort-wasm-*` | ONNX Runtime Web | MIT |
| `static/models/dfine_s_obj365/` | D-FINE, converted by onnx-community | Apache 2.0, see below |
| `static/fonts/` | Archivo, Atkinson Hyperlegible Next and Mono, Doto | SIL Open Font License |

The licence texts are in `static/vendor/` and `static/fonts/`.

D-FINE's code is under Apache 2.0, but its authors warn that models trained on Objects365 may also fall under that dataset's terms. VisionVoice uses it for a university project and not commercially. Check those terms before using it for anything else.
