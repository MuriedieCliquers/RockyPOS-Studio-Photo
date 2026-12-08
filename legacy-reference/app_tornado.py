from concurrent.futures import ThreadPoolExecutor
import os, cv2, numpy as np, tornado.ioloop, tornado.web

EXECUTOR = ThreadPoolExecutor(max_workers=2)
MAX_FILE_BYTES = 15 * 1024 * 1024
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "models", "u2netp.onnx")

if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(f"Model AI tidak ditemukan di {MODEL_PATH}. Silakan unduh u2netp.onnx terlebih dahulu.")

U2NET = cv2.dnn.readNetFromONNX(MODEL_PATH)


def decode_image(b, flags=cv2.IMREAD_COLOR):
    if not b or len(b) > MAX_FILE_BYTES:
        raise ValueError("Ukuran file melebihi batas 15MB atau kosong.")
    img = cv2.imdecode(np.frombuffer(b, np.uint8), flags)
    if img is None:
        raise ValueError("Format gambar tidak valid.")
    return img


def encode_jpeg(img, q=95):
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
    if not ok:
        raise RuntimeError("Gagal encode JPEG.")
    return buf.tobytes()


def encode_png(img):
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise RuntimeError("Gagal encode PNG.")
    return buf.tobytes()


def enhance_true_to_life(b):
    img = decode_image(b)
    den = cv2.bilateralFilter(img, 5, 35, 35)
    l, a, bc = cv2.split(cv2.cvtColor(den, cv2.COLOR_BGR2LAB))
    l_enh = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(8, 8)).apply(l)
    bal = cv2.cvtColor(cv2.merge((l_enh, a, bc)), cv2.COLOR_LAB2BGR)
    g = cv2.GaussianBlur(bal, (0, 0), sigmaX=1.5)
    return encode_jpeg(cv2.addWeighted(bal, 1.25, g, -0.25, 0), 95)


def enhance_beauty_aplus(b):
    img = decode_image(b)
    res = img.astype(np.float32)
    ab, ag, ar = np.mean(res[:, :, 0]), np.mean(res[:, :, 1]), np.mean(res[:, :, 2])
    gray = (ab + ag + ar) / 3.0
    for i, avg in enumerate([ab, ag, ar]):
        res[:, :, i] *= 1.0 + 0.4 * ((gray / (avg + 1e-5)) - 1.0)
    bal = np.clip(res, 0, 255).astype(np.uint8)
    smooth = cv2.bilateralFilter(bal, 9, 55, 55)
    skin = cv2.addWeighted(bal, 0.65, smooth, 0.35, 0)
    l, a, bc = cv2.split(cv2.cvtColor(skin, cv2.COLOR_BGR2LAB))
    l_soft = cv2.createCLAHE(clipLimit=1.3, tileGridSize=(8, 8)).apply(l)
    l_fin = cv2.addWeighted(l, 0.5, l_soft, 0.5, 0)
    bgr = cv2.cvtColor(cv2.merge((l_fin, a, bc)), cv2.COLOR_LAB2BGR)
    blur = cv2.GaussianBlur(bgr, (0, 0), sigmaX=1.2)
    return encode_jpeg(cv2.addWeighted(bgr, 1.15, blur, -0.15, 0), 95)


def enhance_auto_wb(b):
    img = decode_image(b)
    res = img.astype(np.float32)
    ab, ag, ar = np.mean(res[:, :, 0]), np.mean(res[:, :, 1]), np.mean(res[:, :, 2])
    gray = (ab + ag + ar) / 3.0
    for i, avg in enumerate([ab, ag, ar]):
        res[:, :, i] *= 1.0 + 0.75 * ((gray / (avg + 1e-5)) - 1.0)
    return encode_jpeg(np.clip(res, 0, 255).astype(np.uint8), 95)


def guided_filter_gray(guide, src, radius=8, eps=1e-3):
    guide_f = guide.astype(np.float32) / 255.0
    src_f = src.astype(np.float32) / 255.0
    ksize = (2 * radius + 1, 2 * radius + 1)

    mean_I = cv2.boxFilter(guide_f, cv2.CV_32F, ksize)
    mean_p = cv2.boxFilter(src_f, cv2.CV_32F, ksize)
    mean_Ip = cv2.boxFilter(guide_f * src_f, cv2.CV_32F, ksize)
    cov_Ip = mean_Ip - mean_I * mean_p

    mean_II = cv2.boxFilter(guide_f * guide_f, cv2.CV_32F, ksize)
    var_I = mean_II - mean_I * mean_I

    a = cov_Ip / (var_I + eps)
    b = mean_p - a * mean_I

    mean_a = cv2.boxFilter(a, cv2.CV_32F, ksize)
    mean_b = cv2.boxFilter(b, cv2.CV_32F, ksize)

    q = mean_a * guide_f + mean_b
    return np.clip(q * 255.0, 0, 255).astype(np.uint8)


def predict_u2net_mask(img):
    h, w = img.shape[:2]
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    resized = cv2.resize(rgb, (320, 320), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0

    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    norm = (resized - mean) / std

    blob = np.transpose(norm, (2, 0, 1))[np.newaxis, :, :, :]
    U2NET.setInput(blob)
    pred = U2NET.forward()[0, 0]

    p_min, p_max = pred.min(), pred.max()
    if p_max - p_min > 1e-6:
        pred = (pred - p_min) / (p_max - p_min)
    else:
        pred = np.zeros_like(pred)

    mask_u8 = (pred * 255.0).astype(np.uint8)
    full_mask = cv2.resize(mask_u8, (w, h), interpolation=cv2.INTER_CUBIC)

    gray_guide = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    radius = max(5, int(min(w, h) * 0.008))
    return guided_filter_gray(gray_guide, full_mask, radius=radius, eps=1e-3)


def guided_select_background(b, guide_bytes):
    """Gunakan coretan pengguna sebagai seed background, lalu haluskan dengan U2NETP + GrabCut."""
    img = decode_image(b, cv2.IMREAD_COLOR)
    guide_raw = decode_image(guide_bytes, cv2.IMREAD_UNCHANGED)
    h, w = img.shape[:2]
    if guide_raw.ndim == 3 and guide_raw.shape[2] == 4:
        guide = np.maximum(cv2.cvtColor(guide_raw[:, :, :3], cv2.COLOR_BGR2GRAY), guide_raw[:, :, 3])
    elif guide_raw.ndim == 3:
        guide = cv2.cvtColor(guide_raw, cv2.COLOR_BGR2GRAY)
    else:
        guide = guide_raw
    if guide.shape[:2] != (h, w):
        guide = cv2.resize(guide, (w, h), interpolation=cv2.INTER_NEAREST)
    guide = np.where(guide > 20, 255, 0).astype(np.uint8)
    if cv2.countNonZero(guide) < 3:
        raise ValueError("Belum ada garis petunjuk. Gambar garis pada area background terlebih dahulu.")

    # Perkecil untuk menjaga beban GrabCut pada perangkat Android/Termux.
    scale = min(1.0, 1200.0 / max(h, w))
    sw, sh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    small = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA) if scale < 1 else img.copy()
    small_guide = cv2.resize(guide, (sw, sh), interpolation=cv2.INTER_NEAREST) if scale < 1 else guide.copy()

    probability = predict_u2net_mask(small)
    gc_mask = np.full((sh, sw), cv2.GC_PR_BGD, dtype=np.uint8)
    gc_mask[probability >= 105] = cv2.GC_PR_FGD
    gc_mask[probability >= 220] = cv2.GC_FGD
    gc_mask[probability <= 35] = cv2.GC_BGD

    # Jalur yang digambar adalah petunjuk background, bukan hasil hapus langsung.
    seed_radius = max(3, int(round(max(sw, sh) * 0.006)))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (seed_radius * 2 + 1, seed_radius * 2 + 1))
    bg_seed = cv2.dilate(small_guide, kernel, iterations=1) > 0
    gc_mask[bg_seed] = cv2.GC_BGD

    if not np.any(gc_mask == cv2.GC_FGD):
        # Tambahkan seed foreground dari area dengan probabilitas tertinggi.
        _, _, _, max_loc = cv2.minMaxLoc(probability)
        cv2.circle(gc_mask, max_loc, max(2, int(min(sw, sh) * 0.015)), cv2.GC_FGD, -1)
    if not np.any(gc_mask == cv2.GC_BGD):
        gc_mask[0, 0] = cv2.GC_BGD

    bg_model = np.zeros((1, 65), np.float64)
    fg_model = np.zeros((1, 65), np.float64)
    try:
        cv2.grabCut(small, gc_mask, None, bg_model, fg_model, 3, cv2.GC_INIT_WITH_MASK)
        foreground = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    except cv2.error as exc:
        raise ValueError("AI belum dapat memisahkan area tersebut. Coba tarik garis lebih jauh pada background.") from exc

    # Haluskan tepi berdasarkan detail warna; coretan background tetap dipaksa transparan.
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    radius = max(3, int(min(sw, sh) * 0.004))
    alpha_small = guided_filter_gray(gray, foreground, radius=radius, eps=2e-3)
    alpha_small[bg_seed] = 0
    if scale < 1:
        alpha = cv2.resize(alpha_small, (w, h), interpolation=cv2.INTER_CUBIC)
        full_bg_seed = cv2.dilate(guide, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(3, int(max(w, h) * 0.012)) | 1, max(3, int(max(w, h) * 0.012)) | 1)), iterations=1)
        alpha[full_bg_seed > 0] = 0
    else:
        alpha = alpha_small
    alpha = np.clip(alpha, 0, 255).astype(np.uint8)
    return encode_png(alpha)

def remove_selected_object(ib, mb):
    img = decode_image(ib, cv2.IMREAD_COLOR)
    mr = decode_image(mb, cv2.IMREAD_UNCHANGED)
    if len(mr.shape) == 3 and mr.shape[2] == 4:
        rgb_gray = cv2.cvtColor(mr[:, :, :3], cv2.COLOR_BGR2GRAY)
        alpha_ch = mr[:, :, 3]
        mask = cv2.bitwise_and(rgb_gray, alpha_ch)
    elif len(mr.shape) == 3:
        mask = cv2.cvtColor(mr, cv2.COLOR_BGR2GRAY)
    else:
        mask = mr

    if mask.shape[:2] != img.shape[:2]:
        mask = cv2.resize(mask, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)

    # Kontras alpha agar bagian inti objek solid (255) namun helai rambut tetap semi-transparan
    alpha_f = mask.astype(np.float32)
    alpha = np.clip((alpha_f - 25.0) * (255.0 / 205.0), 0, 255).astype(np.uint8)

    rgba = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha
    rgba[alpha == 0, :3] = 0
    return encode_png(rgba)


class BaseApiHandler(tornado.web.RequestHandler):
    def set_default_headers(self):
        self.set_header("Cache-Control", "no-store")

    def validate_file_size(self, file_bytes):
        if not file_bytes:
            self.set_status(400)
            self.write({"error": "File kosong."})
            return False
        if len(file_bytes) > MAX_FILE_BYTES:
            self.set_status(413)
            self.write({"error": "Ukuran gambar melebihi batas maksimal 15MB."})
            return False
        return True


class ImgHandler(BaseApiHandler):
    fn = None

    async def post(self):
        if "file" not in self.request.files:
            self.set_status(400)
            self.write({"error": "File kosong"})
            return
        body = self.request.files["file"][0].get("body", b"")
        if not self.validate_file_size(body):
            return
        try:
            out = await tornado.ioloop.IOLoop.current().run_in_executor(EXECUTOR, self.fn, body)
            self.set_header("Content-Type", "image/jpeg")
            self.write(out)
        except ValueError as ve:
            self.set_status(400)
            self.write({"error": str(ve)})
        except Exception:
            self.set_status(500)
            self.write({"error": "Gagal memproses efek gambar di server."})


class GuidedSelectHandler(BaseApiHandler):
    async def post(self):
        if "file" not in self.request.files or "guide" not in self.request.files:
            self.set_status(400)
            self.write({"error": "Foto dan garis petunjuk wajib dikirim."})
            return
        photo = self.request.files["file"][0].get("body", b"")
        guide = self.request.files["guide"][0].get("body", b"")
        if not self.validate_file_size(photo) or not self.validate_file_size(guide):
            return
        try:
            out = await tornado.ioloop.IOLoop.current().run_in_executor(EXECUTOR, guided_select_background, photo, guide)
            self.set_header("Content-Type", "image/png")
            self.write(out)
        except ValueError as exc:
            self.set_status(400)
            self.write({"error": str(exc)})
        except Exception:
            self.set_status(500)
            self.write({"error": "Gagal memproses petunjuk AI."})


class RemoveHandler(BaseApiHandler):
    async def post(self):
        if "file" not in self.request.files or "mask" not in self.request.files:
            self.set_status(400)
            self.write({"error": "Data tidak lengkap"})
            return
        ib = self.request.files["file"][0].get("body", b"")
        mb = self.request.files["mask"][0].get("body", b"")
        if not self.validate_file_size(ib) or not self.validate_file_size(mb):
            return
        try:
            out = await tornado.ioloop.IOLoop.current().run_in_executor(EXECUTOR, remove_selected_object, ib, mb)
            self.set_header("Content-Type", "image/png")
            self.write(out)
        except ValueError as ve:
            self.set_status(400)
            self.write({"error": str(ve)})
        except Exception:
            self.set_status(500)
            self.write({"error": "Gagal menghapus background gambar."})


class TTLHandler(ImgHandler):
    fn = staticmethod(enhance_true_to_life)


class BeautyHandler(ImgHandler):
    fn = staticmethod(enhance_beauty_aplus)


class WBHandler(ImgHandler):
    fn = staticmethod(enhance_auto_wb)


class NoCacheStatic(tornado.web.StaticFileHandler):
    def set_extra_headers(self, path):
        self.set_header("Cache-Control", "no-cache, must-revalidate")


def make_app():
    sp = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
    return tornado.web.Application([
        (r"/api/true-to-life", TTLHandler),
        (r"/api/beauty-aplus", BeautyHandler),
        (r"/api/auto-wb", WBHandler),
        (r"/api/guided-select", GuidedSelectHandler),
        (r"/api/remove-object", RemoveHandler),
        (r"/(.*)", NoCacheStatic, {"path": sp, "default_filename": "index.html"}),
    ])


if __name__ == "__main__":
    app = make_app()
    port = int(os.environ.get("PORT", 8000))
    host = os.environ.get("HOST", "127.0.0.1")
    lim = MAX_FILE_BYTES + (2 * 1024 * 1024)
    app.listen(port, address=host, max_body_size=lim, max_buffer_size=lim)
    print(f"Server AI U2-Net aktif di http://{host}:{port}")
    tornado.ioloop.IOLoop.current().start()
