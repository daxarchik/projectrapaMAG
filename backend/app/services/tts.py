import base64
import edge_tts

# Природний англійський голос (можна змінити на "en-GB-SoniaNeural" для британського акценту)
DEFAULT_VOICE = "en-US-AriaNeural"


async def text_to_speech_base64(text: str, voice: str = DEFAULT_VOICE) -> str:
    """Генерує MP3-аудіо в пам'яті та повертає його як base64-рядок."""
    communicate = edge_tts.Communicate(text, voice)
    audio_chunks = bytearray()

    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_chunks.extend(chunk["data"])

    return base64.b64encode(bytes(audio_chunks)).decode("utf-8")