import * as THREE from "three";
export { COINS } from "./coinList";

const cache = new Map<string, THREE.CanvasTexture>();

/** A coin face: a gold rim, then the token's logo clipped to a disc. Drawn once per token. */
export function coinFace(symbol: string, image: string): THREE.CanvasTexture {
  const hit = cache.get(symbol);
  if (hit) return hit;
  const S = 512;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  const rim = () => {
    // a struck gold rim: bright bevel on the outside, a recessed groove, then the field
    const grad = g.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, "#fff0b8");
    grad.addColorStop(0.35, "#e7b552");
    grad.addColorStop(0.7, "#b47d22");
    grad.addColorStop(1, "#6e4610");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    g.fill();
    const ring = (r: number, w: number, a: string, b: string) => {
      const rg = g.createLinearGradient(0, 0, S, S);
      rg.addColorStop(0, a);
      rg.addColorStop(1, b);
      g.strokeStyle = rg;
      g.lineWidth = w;
      g.beginPath();
      g.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      g.stroke();
    };
    ring(S / 2 - 6, 6, "rgba(255,250,220,.9)", "rgba(90,55,10,.6)");
    ring(S / 2 - 30, 5, "rgba(80,48,10,.7)", "rgba(255,240,190,.8)");
    // beads around the rim
    for (let i = 0; i < 72; i++) {
      const an = (i / 72) * Math.PI * 2;
      g.fillStyle = "rgba(255,246,210,.55)";
      g.beginPath();
      g.arc(S / 2 + Math.cos(an) * (S / 2 - 18), S / 2 + Math.sin(an) * (S / 2 - 18), 3.2, 0, Math.PI * 2);
      g.fill();
    }
  };
  rim();
  // placeholder face until the logo arrives
  g.fillStyle = "#1a1220";
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - 38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffe9cf";
  g.font = "800 92px 'Bricolage Grotesque', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(symbol.slice(0, 5), S / 2, S / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(symbol, tex);

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    rim();
    g.save();
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2 - 38, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#fff";
    g.fill();
    g.drawImage(img, 38, 38, S - 76, S - 76);
    // a little shine
    // recessed edge shadow + a soft shine on the enamel
    const inner = g.createRadialGradient(S / 2, S / 2, S / 2 - 80, S / 2, S / 2, S / 2 - 38);
    inner.addColorStop(0, "rgba(0,0,0,0)");
    inner.addColorStop(1, "rgba(40,20,0,.45)");
    g.fillStyle = inner;
    g.fillRect(0, 0, S, S);
    const sh = g.createRadialGradient(S * 0.32, S * 0.28, 10, S * 0.32, S * 0.28, S * 0.6);
    sh.addColorStop(0, "rgba(255,255,255,.22)");
    sh.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = sh;
    g.fillRect(0, 0, S, S);
    g.restore();
    tex.needsUpdate = true;
  };
  img.src = image + (image.includes("?") ? "&" : "?") + "tex=1";
  return tex;
}

/** A payout chip: a green disc with an embossed $. */
let payTex: THREE.CanvasTexture | null = null;
export function payoutFace() {
  if (payTex) return payTex;
  const S = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(S * 0.4, S * 0.35, 10, S / 2, S / 2, S / 2);
  grad.addColorStop(0, "#9bffd2");
  grad.addColorStop(1, "#1f9e6c");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(6,40,27,.35)";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - 18, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#06281b";
  g.font = "800 150px 'Bricolage Grotesque', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("$", S / 2, S / 2 + 8);
  payTex = new THREE.CanvasTexture(cv);
  payTex.colorSpace = THREE.SRGBColorSpace;
  return payTex;
}
