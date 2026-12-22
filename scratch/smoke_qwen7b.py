import time
import torch
from PIL import Image

im = Image.open("/content/smoke_bluepill_white.jpg").convert("RGB")
im.thumbnail((512, 512))
model_id = "Qwen/Qwen2.5-VL-7B-Instruct"
t0 = time.time()
try:
    from transformers import AutoProcessor, Qwen2_5_VLForConditionalGeneration, BitsAndBytesConfig

    bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.float16)
    proc = AutoProcessor.from_pretrained(model_id, min_pixels=256 * 28 * 28, max_pixels=512 * 28 * 28)
    print("processor loaded", round(time.time() - t0, 1), "s", flush=True)
    t1 = time.time()
    model = Qwen2_5_VLForConditionalGeneration.from_pretrained(
        model_id, quantization_config=bnb, device_map="auto"
    ).eval()
    print("7B 4-bit model loaded in", round(time.time() - t1, 1), "s; cuda mem allocated GB=",
          round(torch.cuda.memory_allocated() / 1024**3, 2), flush=True)
    prompt = (
        "Inspect this studio hardware asset for 'STM32F103 Blue Pill' (Microcontrollers). "
        "Answer in compact JSON with keys: \"pure_hardware\" (true if no floating pinout callout diagram labels/arrows are baked around the part), "
        "\"studio_quality\" (true if clean macro product/3D render lighting with no watermarks), \"notes\" (short 1-sentence visual summary)."
    )
    msgs = [{"role": "user", "content": [{"type": "image", "image": im}, {"type": "text", "text": prompt}]}]
    text = proc.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    inputs = proc(text=[text], images=[im], padding=True, return_tensors="pt").to(model.device)
    t2 = time.time()
    with torch.no_grad():
        gen = model.generate(**inputs, max_new_tokens=96, do_sample=False)
    trimmed = [o[len(i):] for i, o in zip(inputs.input_ids, gen)]
    reply = proc.batch_decode(trimmed, skip_special_tokens=True)[0].strip()
    print("7B generate", round(time.time() - t2, 1), "s ->", reply[:400], flush=True)
except Exception as e:
    import traceback
    print("QWEN 7B SMOKE ERR", type(e).__name__, str(e)[:250], flush=True)
    traceback.print_exc()
