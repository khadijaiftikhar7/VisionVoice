
import numpy as np
import pyaudiowpatch as pyaudio

from openwakeword.model import Model

CHUNK = 1280
RATE = 16000

print("Loading model...")

model = Model(
    wakeword_models=["hey_jarvis"],
    inference_framework="onnx"
)

audio = pyaudio.PyAudio()

print("\nAvailable microphones:")

for i in range(audio.get_device_count()):
    device = audio.get_device_info_by_index(i)

    if device["maxInputChannels"] > 0:
        print(
            f"Device {i}: {device['name']} "
            f"| Input channels: {device['maxInputChannels']}"
        )

print("\nOpening default microphone...")

try:
    mic = audio.open(
        format=pyaudio.paInt16,
        channels=1,
        rate=RATE,
        input=True,
        frames_per_buffer=CHUNK
    )

    print("\nListening! Say HEY JARVIS.")
    print("Press Ctrl+C to stop.\n")

    while True:
        raw_audio = mic.read(
            CHUNK,
            exception_on_overflow=False
        )

        audio_data = np.frombuffer(raw_audio, dtype=np.int16)

        volume = np.sqrt(np.mean(audio_data.astype(np.float32) ** 2))

        predictions = model.predict(audio_data)

        score = max(predictions.values())

        print(
            f"Microphone volume: {volume:7.1f} | "
            f"Wake-word score: {score:.4f}"
        )

        if score > 0.5:
            print("\n*** HEY JARVIS DETECTED! ***\n")
            model.reset()

except KeyboardInterrupt:
    print("\nTest stopped.")

finally:
    if "mic" in locals():
        mic.stop_stream()
        mic.close()

    audio.terminate()
