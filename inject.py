from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "legacy-reference" / "app_tornado.py"
FUNCTIONS = ROOT / "netlify" / "functions"
CONFIG = ROOT / "netlify.toml"
FRONTEND = ROOT / "public" / "js" / "script.js"

TARGETS = {
    "beauty-aplus": {
        "function": "enhance_beauty_aplus",
        "route": "/api/beauty-aplus",
        "label": "Beauty Natural (A+)",
    },
    "true-to-life": {
        "function": "enhance_true_to_life",
        "route": "/api/true-to-life",
        "label": "Mode Mata Nyata",
    },
    "auto-wb": {
        "function": "enhance_auto_wb",
        "route": "/api/auto-wb",
        "label": "Koreksi Lampu / Auto WB",
    },
}

def stop(message):
    print(f"\n[BERHENTI] {message}")
    sys.exit(1)

def read_text(path, label):
    if not path.is_file():
        stop(f"{label} tidak ditemukan: {path}")
    try:
        return path.read_text(encoding="utf-8")
    except Exception as exc:
        stop(f"Gagal membaca {label}: {exc}")

def extract_function(source, name):
    pattern = rf"(?m)^def {re.escape(name)}\(b\):\s*$"
    match = re.search(pattern, source)
    if not match:
        stop(f"Fungsi sumber {name} tidak ditemukan.")

    start = match.start()
    next_match = re.search(r"(?m)^def |^class |^if __name__", source[match.end():])
    end = match.end() + next_match.start() if next_match else len(source)
    return source[start:end].rstrip()

def main():
    print("================================================")
    print(" ROCKYPOS STUDIO - INJECT MIGRATION INSPECTOR")
    print("================================================")

    source = read_text(SOURCE, "Referensi backend lama")
    config = read_text(CONFIG, "Konfigurasi Netlify")
    frontend = read_text(FRONTEND, "Frontend editor")

    if not FUNCTIONS.is_dir():
        stop("Folder netlify/functions tidak ditemukan.")

    print("\n[1/5] Memeriksa fungsi Python sumber")
    extracted = {}

    for slug, item in TARGETS.items():
        code = extract_function(source, item["function"])
        extracted[slug] = code
        print(f"  [OK] {item['function']}")

    print("\n[2/5] Memeriksa route lama")
    for slug, item in TARGETS.items():
        if item["route"] not in source:
            stop(f"Route lama tidak ditemukan: {item['route']}")
        print(f"  [OK] {item['route']}")

    print("\n[3/5] Memeriksa endpoint frontend")
    for slug, item in TARGETS.items():
        if item["route"] not in frontend:
            stop(f"Frontend tidak memanggil endpoint {item['route']}")
        print(f"  [OK] {item['route']}")

    print("\n[4/5] Memeriksa kondisi backend Netlify")
    for slug in TARGETS:
        target = FUNCTIONS / f"{slug}.mjs"
        if target.exists():
            print(f"  [INFO] File sudah ada: {target.name}")
        else:
            print(f"  [SIAP] File belum ada: {target.name}")

        route = TARGETS[slug]["route"]
        if route in config:
            print(f"  [INFO] Redirect sudah tercantum: {route}")
        else:
            print(f"  [SIAP] Redirect belum ada: {route}")

    print("\n[5/5] Menganalisis operasi OpenCV")
    operations = {
        "enhance_true_to_life": [
            "bilateralFilter", "COLOR_BGR2LAB", "createCLAHE",
            "GaussianBlur", "addWeighted"
        ],
        "enhance_beauty_aplus": [
            "bilateralFilter", "COLOR_BGR2LAB", "createCLAHE",
            "GaussianBlur", "addWeighted"
        ],
        "enhance_auto_wb": [
            "np.mean", "np.clip", "astype"
        ],
    }

    for name, ops in operations.items():
        found = [op for op in ops if op in extracted[
            next(k for k, v in TARGETS.items() if v["function"] == name)
        ]]
        print(f"  {name}: {', '.join(found)}")

    print("\n================================================")
    print(" PEMERIKSAAN SELESAI")
    print("================================================")
    print("Tidak ada file proyek yang diubah.")
    print("Tidak ada backup yang dibuat.")
    print("Belum ada kode Python yang dimasukkan ke runtime Netlify.")
    print("\nTahap berikutnya: menyusun implementasi JavaScript")
    print("dengan mempertahankan karakter algoritma sumber.")

if __name__ == "__main__":
    main()
