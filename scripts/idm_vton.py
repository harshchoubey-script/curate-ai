import contextlib
import json
import os
import shutil
import sys
from gradio_client import Client, handle_file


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

            generated_file = result[0] if isinstance(result, (list, tuple)) else result
            if isinstance(generated_file, dict):
                generated_file = generated_file.get("path") or generated_file.get("url")

            if not generated_file or not os.path.exists(generated_file):
                raise RuntimeError(f"Space {space} did not return a local output image.")

            shutil.copyfile(generated_file, output_path)
            print(json.dumps({"ok": True, "space": space, "output": output_path}))
            return 0
        except Exception as exc:
            last_error = f"{space}: {exc}"

    print(json.dumps({"ok": False, "error": last_error}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
