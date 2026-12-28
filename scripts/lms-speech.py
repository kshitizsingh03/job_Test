"""Speech to text for an optional offline worker with a local multilingual model."""
import os
from pathlib import Path
import sys

from faster_whisper import WhisperModel


def main():
    directory = Path(os.environ["LMS_WHISPER_MODEL"]).resolve(strict=True)
    if not directory.is_dir():
        raise ValueError("A local model directory is required")
    model = WhisperModel(str(directory), device="cpu", compute_type="int8",
                         local_files_only=True)
    # File-like input keeps the decoder on the worker's private media file.
    with open(sys.argv[1], "rb") as media:
        segments, _ = model.transcribe(media, vad_filter=True, beam_size=3)
        for segment in segments:
            print(segment.text.strip())


if __name__ == "__main__":
    main()
