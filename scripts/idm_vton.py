import contextlib
import json
import os
import shutil
import sys
import urllib.request
from gradio_client import Client, handle_file


def extract_image_ref(item):
    if isinstance(item, dict):
        return item.get("path") or item.get("url") or extract_image_ref(item.get("image"))
    if isinstance(item, (list, tuple)) and item:
        return extract_image_ref(item[0])
    if isinstance(item, str) and item.strip():
        return item.strip()
    return None


def materialize_result(result, output_path: str, space: str) -> None:
    ref = extract_image_ref(result)
    if not ref:
        raise RuntimeError(f"Space {space} did not return a local output image.")

    if os.path.exists(ref):
        shutil.copyfile(ref, output_path)
        return

    if ref.startswith("http://") or ref.startswith("https://"):
        urllib.request.urlretrieve(ref, output_path)
        if os.path.exists(output_path) and os.path.getsize(output_path) > 0:
            return

    raise RuntimeError(f"Space {space} output path was not accessible: {ref}")


def run_space(space: str, person_path: str, product_path: str, garment_desc: str, hf_token: str | None):
    client = Client(space, token=hf_token, verbose=False) if hf_token else Client(space, verbose=False)

    if space == "WeShopAI/WeShopAI-Virtual-Try-On":
        return client.predict(
            main_image=handle_file(product_path),
            background_image=handle_file(person_path),
            api_name="/generate_image",
        )

    return client.predict(
        dict={
            "background": handle_file(person_path),
            "layers": [],
            "composite": None,
        },
        garm_img=handle_file(product_path),
        garment_des=garment_desc or "shirt, saree, or ethnic garment",
        is_checked=True,
        is_checked_crop=False,
        denoise_steps=30,
        seed=42,
        api_name="/tryon",
    )


def main() -> int:
    if len(sys.argv) < 5:
        print(json.dumps({"ok": False, "error": "Missing arguments"}))
        return 1

    person_path = sys.argv[1]
    product_path = sys.argv[2]
    garment_desc = sys.argv[3]
    output_path = sys.argv[4]
    spaces = (
        [s.strip() for s in sys.argv[5].split(",") if s.strip()]
        if len(sys.argv) > 5
        else ["WeShopAI/WeShopAI-Virtual-Try-On", "yisol/IDM-VTON", "Nymbo/Virtual-Try-On"]
    )
    hf_token = os.environ.get("HUGGINGFACE_TOKEN") or None

    last_error = "Unknown error"
    for space in spaces:
        try:
            with contextlib.redirect_stdout(sys.stderr):
                result = run_space(space, person_path, product_path, garment_desc, hf_token)

            materialize_result(result, output_path, space)
            print(json.dumps({"ok": True, "space": space, "output": output_path}))
            return 0
        except Exception as exc:
            last_error = f"{space}: {exc}"

    print(json.dumps({"ok": False, "error": last_error}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
